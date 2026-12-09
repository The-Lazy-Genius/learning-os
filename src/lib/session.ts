import { Arm, db, Kind, Stage } from "./db";
import { getPack, Pack, publicQuestion, question as findQ, skillLabel } from "./packs";
import { nextUnlock, QState } from "./policy";
import { sessionQuestions } from "./progress";

export type Session = { id: number; learner_id: number; pack_id: string; kind: Kind; stage: Stage; xp: number; streak: number; best_streak: number; name: string; arm: Arm };

export function getSession(id: number): Session | undefined {
  return db().prepare("SELECT s.*, l.name, l.arm FROM sessions s JOIN learners l ON l.id=s.learner_id WHERE s.id=?").get(id) as Session | undefined;
}

export function packOf(s: Session): Pack {
  const p = getPack(s.pack_id);
  if (!p) throw new Error(`Topic "${s.pack_id}" is missing from content/packs.`);
  return p;
}

export function qstate(sessionId: number, qid: string): QState & { bot_msgs: number; skipped: number; final_sql: string | null; solved_at: number | null } {
  db().prepare("INSERT OR IGNORE INTO qstate (session_id, question_id) VALUES (?,?)").run(sessionId, qid);
  return db().prepare("SELECT * FROM qstate WHERE session_id=? AND question_id=?").get(sessionId, qid) as never;
}

export function inSession(sessionId: number, qid: string) {
  return !!db().prepare("SELECT 1 FROM session_questions WHERE session_id=? AND question_id=?").get(sessionId, qid);
}

/** Everything the learner screen needs. Answers never leave the server. */
export function view(sessionId: number) {
  const s = getSession(sessionId);
  if (!s) return null;
  const pack = packOf(s);
  const phase = s.stage === "test" || s.stage === "mood2" || (s.stage === "done" && s.kind !== "practice") ? "test" : "practice";
  const qs = sessionQuestions(sessionId, phase);
  const states = qs.map((q) => {
    const st = qstate(sessionId, q.id);
    return {
      ...publicQuestion(q),
      skillLabel: skillLabel(pack, q.skill),
      // Test correctness stays hidden until the end.
      solved: q.phase === "test" && s.stage !== "done" ? false : !!st.solved,
      answered: !!st.final_sql,
      savedAnswer: q.phase === "test" ? st.final_sql : null,
      skipped: !!st.skipped,
      attempts: st.attempts,
      hintLevel: st.hint_level,
      borrowed: !!st.borrowed,
      unlock: s.arm === "tutor" && q.phase === "practice" ? nextUnlock(sessionId, pack, q, st) : null,
      hints:
        s.arm === "tutor" && q.phase === "practice"
          ? (db().prepare("SELECT level, text, source FROM hints WHERE session_id=? AND question_id=? ORDER BY id").all(sessionId, q.id) as { level: number; text: string; source: string }[])
          : [],
      chat: q.phase === "practice" ? (db().prepare("SELECT role, text FROM chats WHERE session_id=? AND question_id=? ORDER BY id").all(sessionId, q.id) as { role: string; text: string }[]) : [],
    };
  });
  const results =
    s.stage === "done"
      ? sessionQuestions(sessionId, s.kind === "practice" ? "practice" : "test").map((q) => {
          const st = qstate(sessionId, q.id);
          return { id: q.id, title: q.title, correct: !!st.solved, answered: q.phase === "test" ? !!st.final_sql : !!st.solved, unaided: !!st.solved && st.hint_level === 0 && st.bot_msgs === 0 };
        })
      : null;
  return {
    pack: { id: pack.id, title: pack.title, hasSql: qs.some((q) => q.type === "sql") },
    session: { id: s.id, kind: s.kind, stage: s.stage, xp: s.xp, streak: s.streak, best_streak: s.best_streak, name: s.name, arm: s.arm },
    questions: states,
    results,
  };
}

export function award(sessionId: number, qid: string, arm: Arm) {
  const s = getSession(sessionId)!;
  const q = findQ(packOf(s), qid)!;
  const st = qstate(sessionId, qid);
  const unaided = arm === "tutor" ? st.hint_level === 0 : st.bot_msgs === 0;
  const bonus = arm === "tutor" ? ([20, 12, 6, 2, 0][st.hint_level] ?? 0) : unaided ? 20 : 0;
  const streak = unaided ? s.streak + 1 : 0;
  const gained = 10 + bonus + (q.level - 1) * 5;
  db().prepare("UPDATE sessions SET xp=xp+?, streak=?, best_streak=MAX(best_streak, ?) WHERE id=?").run(gained, streak, streak, sessionId);
  return { gained, streak, unaided };
}
