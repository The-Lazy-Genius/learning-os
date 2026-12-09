import { Arm, db } from "./db";
import { Pack, question } from "./packs";

type SRow = { id: number; learner_id: number; kind: string; stage: string; started_at: string; test_started_at: string | null; finished_at: string | null; xp: number };
type QRow = { session_id: number; question_id: string; phase: string; solved: number | null; skipped: number | null; hint_level: number | null; borrowed: number | null; bot_msgs: number | null };
type Mood = { session_id: number; phase: string; enjoy: number; more: number; bored: number; confident: number };

const mins = (a: string | null, b: string | null) => (a && b ? (new Date(b + "Z").getTime() - new Date(a + "Z").getTime()) / 60000 : null);

export function learnerRows(pack: Pack) {
  const learners = db().prepare("SELECT id, name, arm, note FROM learners ORDER BY id").all() as { id: number; name: string; arm: Arm; note: string | null }[];
  const sessions = db().prepare("SELECT * FROM sessions WHERE pack_id=? ORDER BY id").all(pack.id) as SRow[];
  const qs = db()
    .prepare("SELECT sq.session_id, sq.question_id, sq.phase, q.solved, q.skipped, q.hint_level, q.borrowed, q.bot_msgs FROM session_questions sq LEFT JOIN qstate q ON q.session_id=sq.session_id AND q.question_id=sq.question_id")
    .all() as QRow[];
  const hints = db().prepare("SELECT session_id, level, source FROM hints").all() as { session_id: number; level: number; source: string }[];
  const moods = db().prepare("SELECT * FROM moods").all() as Mood[];

  return learners.map((l) => {
    const mine = sessions.filter((s) => s.learner_id === l.id);
    const study = mine.find((s) => s.kind === "study");
    const retest = mine.find((s) => s.kind === "retest" && s.stage === "done");
    const ids = new Set(mine.map((s) => s.id));
    const myQs = qs.filter((q) => ids.has(q.session_id));
    const practice = myQs.filter((q) => q.phase === "practice");
    const studyPractice = study ? practice.filter((q) => q.session_id === study.id) : [];
    const testOf = (s?: SRow) => (s && s.stage === "done" ? myQs.filter((q) => q.session_id === s.id && q.phase === "test") : null);
    const tA = testOf(study);
    const tB = testOf(retest);
    const bySkill = (t: QRow[] | null) => (t ? (Object.fromEntries(t.map((q) => [question(pack, q.question_id)?.skill ?? "?", !!q.solved])) as Record<string, boolean>) : null);
    const myHints = hints.filter((h) => ids.has(h.session_id));
    const m1 = study ? moods.find((m) => m.session_id === study.id && m.phase === "after_practice") : undefined;
    const m2 = study ? moods.find((m) => m.session_id === study.id && m.phase === "after_test") : undefined;
    return {
      learner_id: l.id,
      name: l.name,
      arm: l.arm,
      sessions: mine.length,
      xp: mine.reduce((a, s) => a + s.xp, 0),
      studyDone: !!study && study.stage === "done",
      stage: mine.at(-1) ? `${mine.at(-1)!.kind} · ${mine.at(-1)!.stage}` : "—",
      practiceSolved: studyPractice.filter((q) => q.solved).length,
      practiceUnaided: studyPractice.filter((q) => q.solved && !q.hint_level && !q.bot_msgs).length,
      practiceTotalSolved: practice.filter((q) => q.solved).length,
      practiceTotal: practice.length,
      testA: tA ? tA.filter((q) => q.solved).length : null,
      testB: tB ? tB.filter((q) => q.solved).length : null,
      skillA: bySkill(tA),
      skillB: bySkill(tB),
      hintsByLevel: [1, 2, 3, 4].map((lv) => myHints.filter((h) => h.level === lv).length),
      guardBlocks: myHints.filter((h) => h.source === "guard").length,
      llmHints: myHints.filter((h) => h.source === "llm").length,
      botMsgs: practice.reduce((a, q) => a + (q.bot_msgs ?? 0), 0),
      practiceMin: study ? mins(study.started_at, study.test_started_at) : null,
      testMin: study ? mins(study.test_started_at, study.finished_at) : null,
      m1,
      m2,
    };
  });
}
export type LearnerRow = ReturnType<typeof learnerRows>[number];

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

/** Two-sided permutation test on the difference in means. Honest for tiny samples. */
function permutationP(a: number[], b: number[], iters = 10000) {
  if (a.length < 2 || b.length < 2) return null;
  const obs = Math.abs(mean(a) - mean(b));
  const all = [...a, ...b];
  let seed = 7;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296), seed / 4294967296);
  let hits = 0;
  for (let i = 0; i < iters; i++) {
    for (let j = all.length - 1; j > 0; j--) {
      const k = Math.floor(rand() * (j + 1));
      [all[j], all[k]] = [all[k], all[j]];
    }
    if (Math.abs(mean(all.slice(0, a.length)) - mean(all.slice(a.length))) >= obs - 1e-9) hits++;
  }
  return (hits + 1) / (iters + 1);
}

export function metrics(pack: Pack) {
  const rows = learnerRows(pack).filter((r) => r.sessions > 0);
  const n = pack.skills.length;
  const arm = (a: Arm) => {
    const g = rows.filter((r) => r.arm === a);
    const A = g.filter((r) => r.testA !== null).map((r) => r.testA!);
    const B = g.filter((r) => r.testB !== null).map((r) => r.testB!);
    const studied = g.filter((r) => r.studyDone);
    const avg = (f: (r: LearnerRow) => number | undefined | null) => {
      const v = studied.map(f).filter((x): x is number => typeof x === "number");
      return v.length ? mean(v) : null;
    };
    const skill = (k: "skillA" | "skillB") => {
      const withT = g.filter((r) => r[k]);
      return Object.fromEntries(pack.skills.map((s) => [s.id, withT.length ? withT.filter((r) => r[k]![s.id]).length / withT.length : null])) as Record<string, number | null>;
    };
    return {
      n: g.length,
      A,
      B,
      meanA: A.length ? mean(A) : null,
      meanB: B.length ? mean(B) : null,
      practiceMean: avg((r) => r.practiceSolved),
      practiceUnaided: avg((r) => r.practiceUnaided),
      moreAfterTest: avg((r) => r.m2?.more),
      motivationDrop: avg((r) => (r.m1 && r.m2 ? r.m2.more - r.m1.more : undefined)),
      skillA: skill("skillA"),
      skillB: skill("skillB"),
    };
  };
  const tutor = arm("tutor");
  const bot = arm("answerbot");
  const diff = (x: number | null, y: number | null) => (x === null || y === null ? null : x - y);
  return {
    rows,
    tutor,
    bot,
    effectA: diff(tutor.meanA, bot.meanA),
    effectB: diff(tutor.meanB, bot.meanB),
    pA: permutationP(tutor.A, bot.A),
    pB: permutationP(tutor.B, bot.B),
    completionGap: diff(tutor.practiceMean, bot.practiceMean),
    allHints: rows.reduce((a, r) => a.map((x, i) => x + r.hintsByLevel[i]), [0, 0, 0, 0]),
    guardBlocks: rows.reduce((a, r) => a + r.guardBlocks, 0),
    llmHints: rows.reduce((a, r) => a + r.llmHints, 0),
    n,
    totals: { learners: rows.length, studied: rows.filter((r) => r.studyDone).length, retested: rows.filter((r) => r.testB !== null).length },
  };
}
