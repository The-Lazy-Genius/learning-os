import { createLearner } from "@/lib/auth";
import { db } from "@/lib/db";
import { defaultPackId, getPack, packs } from "@/lib/packs";
import { learnerState, totals } from "@/lib/progress";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const pack = getPack(new URL(req.url).searchParams.get("topic") ?? "") ?? getPack(defaultPackId());
  const ls = db().prepare("SELECT id, name, arm, note FROM learners ORDER BY id DESC").all() as { id: number; name: string; arm: string; note: string | null }[];
  const score = db().prepare(
    `SELECT SUM(q.solved) c FROM sessions s JOIN session_questions sq ON sq.session_id=s.id AND sq.phase='test'
     LEFT JOIN qstate q ON q.session_id=s.id AND q.question_id=sq.question_id
     WHERE s.learner_id=? AND s.pack_id=? AND s.kind=? AND s.stage='done'`,
  );
  return Response.json({
    topics: packs().map((p) => ({ id: p.id, title: p.title })),
    topic: pack ? { id: pack.id, title: pack.title, n: pack.skills.length } : null,
    learners: ls.map((l) => {
      if (!pack) return { ...l, xp: 0, current: null, next: { kind: null, label: "—" }, scoreA: null, scoreB: null };
      const st = learnerState(l.id, pack);
      const open = st.sessions.find((s) => s.stage !== "done");
      return {
        ...l,
        xp: totals(l.id).xp,
        current: open ? `${open.kind} · ${open.stage}` : null,
        next: st.next,
        scoreA: st.tookA ? ((score.get(l.id, pack.id, "study") as { c: number | null }).c ?? 0) : null,
        scoreB: st.tookB ? ((score.get(l.id, pack.id, "retest") as { c: number | null }).c ?? 0) : null,
      };
    }),
  });
}

export async function POST(req: Request) {
  const b = await req.json();
  const name = String(b.name ?? "").trim();
  if (!name) return Response.json({ error: "Name required" }, { status: 400 });
  return Response.json(createLearner(name, b.note ?? null, b.arm === "tutor" || b.arm === "answerbot" ? b.arm : undefined));
}

export async function DELETE(req: Request) {
  const id = Number(new URL(req.url).searchParams.get("id"));
  const sessions = db().prepare("SELECT id FROM sessions WHERE learner_id=?").all(id) as { id: number }[];
  for (const s of sessions) for (const t of ["qstate", "attempts", "hints", "chats", "moods", "session_questions"]) db().prepare(`DELETE FROM ${t} WHERE session_id=?`).run(s.id);
  db().prepare("DELETE FROM sessions WHERE learner_id=?").run(id);
  db().prepare("DELETE FROM tokens WHERE learner_id=?").run(id);
  db().prepare("DELETE FROM learners WHERE id=?").run(id);
  return Response.json({ ok: true });
}
