import { canAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { question as findQ } from "@/lib/packs";
import { answerBot, askTutor, makeHint, nextUnlock } from "@/lib/policy";
import { gradeSimple, gradeSql, rowKeys, run, SqlError } from "@/lib/practice";
import { sessionQuestions, stagesFor } from "@/lib/progress";
import { award, getSession, inSession, packOf, qstate, view } from "@/lib/session";

export const runtime = "nodejs";

async function guard(id: number) {
  const s = getSession(id);
  if (!s) return { error: Response.json({ error: "Session not found" }, { status: 404 }) };
  const a = await canAccess(s.learner_id);
  if (!a.ok) return { error: Response.json({ error: `You're signed in as ${a.me?.name}. This session belongs to someone else.` }, { status: 403 }) };
  return { s };
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await params;
  if (action !== "view") return Response.json({ error: "Not found" }, { status: 404 });
  const g = await guard(Number(id));
  if (g.error) return g.error;
  try {
    return Response.json(view(Number(id)));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id: sid, action } = await params;
  const id = Number(sid);
  const g = await guard(id);
  if (g.error) return g.error;
  const s = g.s!;
  const b = await req.json().catch(() => ({}));

  try {
    const pack = packOf(s);
    const qFromBody = () => {
      const q = findQ(pack, String(b.qid));
      if (!q || !inSession(id, q.id)) throw new SqlError("That question isn't part of this session.");
      return q;
    };

    switch (action) {
      case "advance": {
        const order = stagesFor(s.kind) as readonly string[];
        const next = order[order.indexOf(s.stage) + 1];
        if (!next) return Response.json({ error: "Already done" }, { status: 400 });
        if (s.stage === "practice") {
          const open = sessionQuestions(id, "practice").filter((q) => {
            const st = qstate(id, q.id);
            return !st.solved && !st.skipped;
          });
          if (open.length) return Response.json({ error: `Finish or skip ${open.length} more practice question(s) first.` }, { status: 400 });
        }
        db()
          .prepare(
            `UPDATE sessions SET stage=?,
              test_started_at=CASE WHEN ?='test' THEN datetime('now') ELSE test_started_at END,
              finished_at=CASE WHEN ?='done' THEN datetime('now') ELSE finished_at END WHERE id=?`,
          )
          .run(next, next, next, id);
        if (next === "done") {
          const correct = sessionQuestions(id, "test").filter((q) => qstate(id, q.id).solved).length;
          db().prepare("UPDATE sessions SET xp=xp+? WHERE id=?").run(correct * 15, id);
        }
        return Response.json(view(id));
      }

      case "open": {
        const q = qFromBody();
        qstate(id, q.id);
        db().prepare("UPDATE qstate SET opened_at=COALESCE(opened_at, ?) WHERE session_id=? AND question_id=?").run(Date.now(), id, q.id);
        return Response.json({ ok: true });
      }

      // Run (SQL only) / check (practice) / submit (solo round) — every question type.
      case "answer": {
        const q = qFromBody();
        const answer = String(b.answer ?? "");
        const submit = !!b.submit;
        const isTest = q.phase === "test";
        if (isTest && s.stage !== "test") return Response.json({ error: "The solo round isn't open." }, { status: 400 });
        if (!isTest && s.stage !== "practice") return Response.json({ error: "Practice is closed." }, { status: 400 });
        const log = db().prepare("INSERT INTO attempts (session_id, question_id, kind, sql, ok, error) VALUES (?,?,?,?,?,?)");
        const unlock = () => (s.arm === "tutor" && !isTest ? nextUnlock(id, pack, q, qstate(id, q.id)) : null);

        // ----- SQL -----
        if (q.type === "sql") {
          let result;
          try {
            result = await run(pack, answer);
          } catch (e) {
            const msg = (e as Error).message;
            log.run(id, q.id, submit ? "submit" : "run", answer, 0, msg);
            if (!isTest) db().prepare("UPDATE qstate SET attempts=attempts+1 WHERE session_id=? AND question_id=?").run(id, q.id);
            return Response.json({ error: msg, unlock: unlock() });
          }
          if (isTest) {
            if (submit) {
              const gr = await gradeSql(pack, q, result);
              log.run(id, q.id, "submit", answer, gr.correct ? 1 : 0, null);
              db().prepare("UPDATE qstate SET final_sql=?, solved=?, solved_at=? WHERE session_id=? AND question_id=?").run(answer, gr.correct ? 1 : 0, Date.now(), id, q.id);
              return Response.json({ result, submitted: true });
            }
            log.run(id, q.id, "run", answer, null, null);
            return Response.json({ result });
          }
          const gr = await gradeSql(pack, q, result);
          log.run(id, q.id, "run", answer, gr.correct ? 1 : 0, null);
          let xp = null;
          if (gr.correct && !qstate(id, q.id).solved) {
            db().prepare("UPDATE qstate SET solved=1, solved_at=?, final_sql=? WHERE session_id=? AND question_id=?").run(Date.now(), answer, id, q.id);
            xp = award(id, q.id, s.arm);
          } else if (!gr.correct) db().prepare("UPDATE qstate SET attempts=attempts+1 WHERE session_id=? AND question_id=?").run(id, q.id);
          return Response.json({
            result,
            grade: { correct: gr.correct, reason: gr.reason },
            expected: gr.expected,
            gotKeys: rowKeys(result),
            expKeys: rowKeys(gr.expected),
            xp,
            unlock: unlock(),
          });
        }

        // ----- choice / text -----
        const gr = gradeSimple(q, answer);
        if (isTest) {
          log.run(id, q.id, "submit", answer, gr.correct ? 1 : 0, null);
          db().prepare("UPDATE qstate SET final_sql=?, solved=?, solved_at=? WHERE session_id=? AND question_id=?").run(answer, gr.correct ? 1 : 0, Date.now(), id, q.id);
          return Response.json({ submitted: true });
        }
        log.run(id, q.id, "run", answer, gr.correct ? 1 : 0, null);
        let xp = null;
        if (gr.correct && !qstate(id, q.id).solved) {
          db().prepare("UPDATE qstate SET solved=1, solved_at=?, final_sql=? WHERE session_id=? AND question_id=?").run(Date.now(), answer, id, q.id);
          xp = award(id, q.id, s.arm);
        } else if (!gr.correct) db().prepare("UPDATE qstate SET attempts=attempts+1 WHERE session_id=? AND question_id=?").run(id, q.id);
        return Response.json({ grade: { correct: gr.correct, reason: gr.reason, explanation: gr.correct ? q.explanation : undefined }, xp, unlock: unlock() });
      }

      case "hint": {
        if (s.arm !== "tutor" || s.stage !== "practice") return Response.json({ error: "No hints here." }, { status: 400 });
        const q = qFromBody();
        const u = nextUnlock(id, pack, q, qstate(id, q.id));
        if (!u.available) return Response.json({ error: u.why, unlock: u }, { status: 400 });
        const last = db().prepare("SELECT sql, error FROM attempts WHERE session_id=? AND question_id=? ORDER BY id DESC LIMIT 1").get(id, q.id) as { sql: string; error: string | null } | undefined;
        const h = await makeHint(pack, q, u.level, last?.sql ?? "", last?.error ?? null);
        db().prepare("INSERT INTO hints (session_id, question_id, level, source, text) VALUES (?,?,?,?,?)").run(id, q.id, u.level, h.source, h.text);
        db().prepare("UPDATE qstate SET hint_level=?, borrowed=CASE WHEN ?=4 THEN 1 ELSE borrowed END WHERE session_id=? AND question_id=?").run(u.level, u.level, id, q.id);
        return Response.json({ hint: { level: u.level, ...h }, unlock: nextUnlock(id, pack, q, qstate(id, q.id)) });
      }

      case "chat": {
        if (s.stage !== "practice") return Response.json({ error: "The assistant is off during the solo round." }, { status: 400 });
        const q = qFromBody();
        const msg = String(b.message ?? "").trim().slice(0, 1500);
        if (!msg) return Response.json({ error: "Type a message." }, { status: 400 });
        const history = (db().prepare("SELECT role, text FROM chats WHERE session_id=? AND question_id=? ORDER BY id").all(id, q.id) as { role: "user" | "assistant"; text: string }[]).map((m) => ({ role: m.role, content: m.text }));
        history.push({ role: "user", content: msg });
        const reply = s.arm === "answerbot" ? await answerBot(pack, q, history) : await askTutor(pack, q, history, String(b.current ?? ""));
        const ins = db().prepare("INSERT INTO chats (session_id, question_id, role, text) VALUES (?,?,?,?)");
        ins.run(id, q.id, "user", msg);
        ins.run(id, q.id, "assistant", reply);
        db().prepare("UPDATE qstate SET bot_msgs=bot_msgs+1 WHERE session_id=? AND question_id=?").run(id, q.id);
        return Response.json({ reply });
      }

      case "skip": {
        const q = qFromBody();
        const need = q.type === "choice" ? 1 : 2;
        if (q.phase === "practice" && qstate(id, q.id).attempts < need) return Response.json({ error: `Give it at least ${need === 1 ? "one try" : "two tries"} before skipping.` }, { status: 400 });
        db().prepare("UPDATE qstate SET skipped=1 WHERE session_id=? AND question_id=?").run(id, q.id);
        db().prepare("UPDATE sessions SET streak=0 WHERE id=?").run(id);
        return Response.json(view(id));
      }

      case "mood": {
        const phase = s.stage === "mood1" ? "after_practice" : s.stage === "mood2" ? "after_test" : null;
        if (!phase) return Response.json({ error: "Not now." }, { status: 400 });
        const v = (k: string) => Math.max(1, Math.min(5, Number(b[k]) || 3));
        db().prepare("INSERT OR REPLACE INTO moods (session_id, phase, enjoy, more, bored, confident) VALUES (?,?,?,?,?,?)").run(id, phase, v("enjoy"), v("more"), v("bored"), v("confident"));
        return Response.json({ ok: true });
      }
    }
    return Response.json({ error: "Unknown action" }, { status: 404 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: e instanceof SqlError ? 400 : 500 });
  }
}
