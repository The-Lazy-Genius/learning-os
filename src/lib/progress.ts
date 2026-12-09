import { Arm, db, getSetting, Kind } from "./db";
import { getPack, Pack, practiceOf, question, testForm } from "./packs";

/**
 * Per-learner, per-topic progress: skill mastery, what they've seen, what's next.
 * Mastery comes from practice outcomes only — how much help each solve needed.
 */

type Outcome = { question_id: string; solved: number; hint_level: number; bot_msgs: number; arm: Arm };

export function outcomeScore(o: Outcome) {
  if (!o.solved) return 0;
  if (o.arm === "tutor") return [1, 0.7, 0.45, 0.2, 0.05][o.hint_level] ?? 0;
  return o.bot_msgs === 0 ? 1 : 0.25; // answer-bot users who asked for the answer get little credit
}

/** 0..1 per skill: average of the last three practice outcomes for that skill. */
export function mastery(learnerId: number, pack: Pack): Record<string, number | null> {
  const out = db()
    .prepare(
      `SELECT q.question_id, q.solved, q.hint_level, q.bot_msgs, l.arm FROM qstate q
       JOIN sessions s ON s.id=q.session_id JOIN learners l ON l.id=s.learner_id
       JOIN session_questions sq ON sq.session_id=q.session_id AND sq.question_id=q.question_id
       WHERE s.learner_id=? AND s.pack_id=? AND sq.phase='practice' AND (q.solved=1 OR q.skipped=1)
       ORDER BY q.solved_at`,
    )
    .all(learnerId, pack.id) as Outcome[];
  return Object.fromEntries(
    pack.skills.map((s) => {
      const mine = out.filter((o) => question(pack, o.question_id)?.skill === s.id).slice(-3);
      return [s.id, mine.length ? mine.reduce((a, o) => a + outcomeScore(o), 0) / mine.length : null];
    }),
  );
}

/** One practice question per skill, matched to the learner's level, never repeated if avoidable. */
export function pickPractice(learnerId: number, pack: Pack) {
  const m = mastery(learnerId, pack);
  const seen = new Set(
    (db().prepare("SELECT sq.question_id FROM session_questions sq JOIN sessions s ON s.id=sq.session_id WHERE s.learner_id=? AND s.pack_id=?").all(learnerId, pack.id) as { question_id: string }[]).map(
      (r) => r.question_id,
    ),
  );
  return pack.skills
    .map((skill) => {
      const v = m[skill.id];
      const level = v === null ? 1 : v < 0.45 ? 1 : v < 0.8 ? 2 : 3;
      const pool = practiceOf(pack).filter((q) => q.skill === skill.id);
      const fresh = pool.filter((q) => !seen.has(q.id));
      const from = fresh.length ? fresh : pool;
      return from.slice().sort((a, b) => Math.abs(a.level - level) - Math.abs(b.level - level) || a.level - b.level)[0];
    })
    .filter(Boolean);
}

export type LearnerState = {
  next: { kind: Kind | null; label: string; detail: string; sessionId?: number; unlocksAt?: string };
  sessions: { id: number; pack_id: string; kind: Kind; stage: string; started_at: string; finished_at: string | null; xp: number }[];
  tookA: boolean;
  tookB: boolean;
};

export function allSessions(learnerId: number) {
  return db().prepare("SELECT id, pack_id, kind, stage, started_at, finished_at, xp FROM sessions WHERE learner_id=? ORDER BY id DESC").all(learnerId) as LearnerState["sessions"];
}

export function totals(learnerId: number) {
  const sessions = allSessions(learnerId);
  const xp = sessions.reduce((a, s) => a + s.xp, 0);
  // Day streak: consecutive local days (ending today or yesterday) with a finished session.
  const days = [...new Set(sessions.filter((s) => s.finished_at).map((s) => new Date(s.finished_at + "Z").toLocaleDateString("en-CA")))].sort().reverse();
  let dayStreak = 0;
  const cursor = new Date();
  if (days[0] !== cursor.toLocaleDateString("en-CA")) cursor.setDate(cursor.getDate() - 1);
  for (const d of days) {
    if (d === cursor.toLocaleDateString("en-CA")) {
      dayStreak++;
      cursor.setDate(cursor.getDate() - 1);
    } else break;
  }
  return { xp, dayStreak };
}

export function learnerState(learnerId: number, pack: Pack): LearnerState {
  const sessions = allSessions(learnerId).filter((s) => s.pack_id === pack.id);
  const open = sessions.find((s) => s.stage !== "done");
  const firstStudy = sessions.filter((s) => s.kind === "study" && s.stage === "done").at(-1);
  const tookA = !!firstStudy;
  const tookB = sessions.some((s) => s.kind === "retest" && s.stage === "done");
  const n = pack.skills.length;

  let next: LearnerState["next"];
  if (open) next = { kind: open.kind, label: "Continue your session", detail: open.kind === "retest" ? "Solo retest in progress" : "Pick up where you left off", sessionId: open.id };
  else if (!tookA) next = { kind: "study", label: "Start your first session", detail: `${n} practice questions, then ${n} solo questions` };
  else if (!tookB) {
    const days = Number(getSetting("retestDays")) || 0;
    const unlock = new Date(new Date(firstStudy!.finished_at + "Z").getTime() + days * 86400000);
    if (Date.now() >= unlock.getTime()) next = { kind: "retest", label: "Take the retest", detail: `${n} new solo questions, assistant off` };
    else next = { kind: "practice", label: `Practise ${n} new questions`, detail: "Your retest unlocks soon", unlocksAt: unlock.toISOString() };
  } else next = { kind: "practice", label: `Practise ${n} new questions`, detail: "Matched to your level" };
  return { next, sessions, tookA, tookB };
}

/** Create a session of the given kind for a topic if allowed right now. */
export function startSession(learnerId: number, packId: string, kind: Kind) {
  const pack = getPack(packId);
  if (!pack) throw new Error("That topic doesn't exist (check content/packs).");
  const st = learnerState(learnerId, pack);
  if (st.next.sessionId) return st.next.sessionId; // resume the open one
  if (kind === "retest" && st.next.kind !== "retest") throw new Error(st.tookB ? "Retest already taken." : "The retest isn't unlocked yet.");
  if (kind === "study" && st.tookA) kind = "practice";
  if (kind === "practice" && !st.tookA) kind = "study";

  const r = db().prepare("INSERT INTO sessions (learner_id, pack_id, kind) VALUES (?,?,?)").run(learnerId, pack.id, kind);
  const sid = Number(r.lastInsertRowid);
  const ins = db().prepare("INSERT INTO session_questions (session_id, position, question_id, phase) VALUES (?,?,?,?)");
  let pos = 0;
  if (kind !== "retest") for (const q of pickPractice(learnerId, pack)) ins.run(sid, pos++, q.id, "practice");
  if (kind === "study") for (const q of testForm(pack, "A")) ins.run(sid, pos++, q.id, "test");
  if (kind === "retest") for (const q of testForm(pack, "B")) ins.run(sid, pos++, q.id, "test");
  return sid;
}

export function sessionQuestions(sessionId: number, phase?: "practice" | "test") {
  const s = db().prepare("SELECT pack_id FROM sessions WHERE id=?").get(sessionId) as { pack_id: string } | undefined;
  const pack = s ? getPack(s.pack_id) : undefined;
  if (!pack) return [];
  const rows = db().prepare("SELECT question_id, phase FROM session_questions WHERE session_id=? ORDER BY position").all(sessionId) as { question_id: string; phase: string }[];
  return rows
    .filter((r) => !phase || r.phase === phase)
    .map((r) => question(pack, r.question_id))
    .filter((q): q is NonNullable<typeof q> => !!q);
}

export function stagesFor(kind: Kind) {
  if (kind === "study") return ["intro", "practice", "mood1", "test", "mood2", "done"] as const;
  if (kind === "practice") return ["intro", "practice", "mood1", "done"] as const;
  return ["intro", "test", "mood2", "done"] as const;
}
