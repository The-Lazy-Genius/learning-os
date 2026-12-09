import { db } from "./db";
import { chat } from "./ollama";
import { answerText, Pack, Question, skillLabel } from "./packs";
import { introspect, leaksAnswer } from "./practice";
import { mastery, sessionQuestions } from "./progress";

/**
 * ASSISTED INDEPENDENCE — the hint policy (same for every topic).
 *
 * Rules decide WHEN and HOW MUCH help a learner gets, from what they've already
 * shown they can do without it:
 *   - nothing unlocks until the learner has tried once (retrieve before reading)
 *   - learners who've been solving unaided must try harder before each rung unlocks
 *   - rungs: 1 nudge → 2 concept (with an example on something else) → 3 skeleton → 4 full answer
 *   - rung 4 exists for the "11pm, just tell me" case but costs XP, is logged as
 *     borrowed, and for typed answers paste is disabled so they type it out
 * The model only words the hint for the learner's actual attempt; a guard checks
 * every model hint and replaces it if it gives the answer away.
 */

export const LEVEL_NAME = ["", "Nudge", "Concept", "Skeleton", "Full answer"];
const SECS_PER_LEVEL = 75; // time also unlocks rungs 1–3, so nobody stays stuck

export type QState = { attempts: number; hint_level: number; opened_at: number | null; solved: number; borrowed: number };

/** Has the learner been solving unaided? This session's earlier questions, else past mastery. */
export function independence(sessionId: number, pack: Pack, before: string) {
  const list = sessionQuestions(sessionId, "practice");
  const prev = list.slice(0, Math.max(0, list.findIndex((q) => q.id === before))).map((q) => q.id);
  if (!prev.length) {
    const s = db().prepare("SELECT learner_id FROM sessions WHERE id=?").get(sessionId) as { learner_id: number } | undefined;
    const m = s ? Object.values(mastery(s.learner_id, pack)).filter((x): x is number => x !== null) : [];
    return m.length ? m.reduce((a, b) => a + b, 0) / m.length : 0.5;
  }
  const rows = db()
    .prepare(`SELECT solved, hint_level FROM qstate WHERE session_id=? AND question_id IN (${prev.map(() => "?").join(",")})`)
    .all(sessionId, ...prev) as { solved: number; hint_level: number }[];
  if (!rows.length) return 0.5;
  return rows.reduce((a, r) => a + (r.solved ? (r.hint_level === 0 ? 1 : r.hint_level <= 1 ? 0.6 : 0.25) : 0), 0) / prev.length;
}

export function nextUnlock(sessionId: number, pack: Pack, q: Question, st: QState) {
  const next = st.hint_level + 1;
  if (next > 4) return { level: 4, available: false, needAttempts: 0, waitSecs: 0, why: "You've seen everything." };
  const ind = independence(sessionId, pack, q.id);
  const TABLE = ind >= 0.75 ? [0, 2, 3, 5, 7] : ind >= 0.4 ? [0, 1, 2, 4, 6] : [0, 1, 2, 3, 5];
  // Multiple choice has fewer chances to try, so it needs fewer attempts per rung.
  const needAttempts = q.type === "choice" ? Math.min(TABLE[next], next) : TABLE[next];
  const elapsed = st.opened_at ? (Date.now() - st.opened_at) / 1000 : 0;
  const waitSecs = Math.max(0, Math.round(SECS_PER_LEVEL * next - elapsed));
  const byAttempts = st.attempts >= needAttempts;
  const byTime = st.attempts >= 1 && waitSecs === 0 && next <= 3;
  const available = byAttempts || byTime;
  const left = needAttempts - st.attempts;
  const why = available
    ? `${LEVEL_NAME[next]} unlocked.`
    : st.attempts === 0
      ? "Try once first — even a wrong answer helps you remember."
      : `${LEVEL_NAME[next]} unlocks after ${left} more tr${left === 1 ? "y" : "ies"}${next <= 3 ? ` or in ${waitSecs}s` : ""}.`;
  return { level: next, available, needAttempts, waitSecs, why, independence: ind };
}

function context(pack: Pack, q: Question) {
  const tables = q.type === "sql" ? `\nDatabase tables:\n${introspect(pack).map((t) => `${t.name}(${t.columns.map((c) => c.name).join(", ")})`).join("\n")}` : "";
  const opts = q.type === "choice" ? `\nOptions:\n${q.options!.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join("\n")}` : "";
  return `Topic: ${pack.title}${tables}\nQuestion: ${q.prompt}${opts}\nSkill being practised: ${skillLabel(pack, q.skill)}`;
}

function authoredHint(pack: Pack, q: Question, level: number) {
  const skill = pack.skills.find((s) => s.id === q.skill)!;
  if (level === 1) return q.nudge || `Re-read the question and focus on: ${skill.label}.`;
  if (level === 2) return skill.example ? `${skill.concept}\n\n\`\`\`${q.type === "sql" ? "sql" : ""}\n${skill.example}\n\`\`\`` : skill.concept;
  if (level === 3) return q.skeleton ? (q.type === "sql" ? `Fill in the blanks:\n\n\`\`\`sql\n${q.skeleton}\n\`\`\`` : q.skeleton) : q.type === "choice" ? "Rule out the options you're sure are wrong, then compare the last two against the concept hint." : "Work it out step by step using the concept hint, then check your answer.";
  const full = answerText(q);
  return q.type === "sql" ? `\`\`\`sql\n${full}\n\`\`\`` : `${full}${q.explanation ? `\n\n${q.explanation}` : ""}`;
}

export async function makeHint(pack: Pack, q: Question, level: number, lastAnswer: string, lastError: string | null) {
  const authored = authoredHint(pack, q, level);
  if (level >= 3 || !lastAnswer.trim()) return { text: authored, source: "authored" as const };
  const rules =
    level === 1
      ? "Give ONE short nudge (max 2 sentences) about where to look or what is off in their attempt. Do not state or imply the answer."
      : `Explain the ONE idea they are missing in 2-3 sentences${q.type === "sql" ? ", then show a tiny example ONLY on made-up tables (books, authors, members, loans) — never on the real tables" : ", with a small example about something different"}. Never give the answer.`;
  try {
    const shown = q.type === "choice" ? q.options![Number(lastAnswer)] ?? lastAnswer : lastAnswer;
    const text = await chat(
      `You are a patient tutor for beginners. Help them work out the answer themselves; never hand it over.\n${context(pack, q)}\nRules: ${rules} Be warm and brief. Plain English.`,
      [{ role: "user", content: `My attempt: ${shown}\n${lastError ? `Error: ${lastError}` : "It's not right yet."}\nGive me a level-${level} hint.` }],
    );
    if (await leaksAnswer(pack, q, text)) return { text: authored, source: "guard" as const };
    return { text, source: "llm" as const };
  } catch {
    return { text: authored, source: "authored" as const };
  }
}

/** Free-text "ask your coach" — same policy: guide, don't give. */
export async function askTutor(pack: Pack, q: Question, history: { role: "user" | "assistant"; content: string }[], current: string) {
  try {
    const text = await chat(
      `You are a Socratic tutor for beginners. Reply with a guiding question or a small hint, max 3 sentences. Never give the answer to the question.\n${context(pack, q)}\nLearner's current answer: ${current || "(empty)"}`,
      history,
    );
    if (await leaksAnswer(pack, q, text)) return "Good question — but that would give the answer away. Try the next hint rung, or tell me which part you're unsure about.";
    return text;
  } catch {
    return "The coach model isn't reachable right now. Use the hint ladder — it works offline.";
  }
}

/** BASELINE: an ordinary answer-giving assistant (the chatbot one tab away). */
export async function answerBot(pack: Pack, q: Question, history: { role: "user" | "assistant"; content: string }[]) {
  try {
    return await chat(
      `You are a helpful assistant. Give the learner the complete answer to their question${q.type === "sql" ? " as a working SQL query in a ```sql code block" : ""}, with a one-line explanation.\n${context(pack, q)}`,
      history,
      0.2,
    );
  } catch {
    return q.type === "sql" ? `Here's the query:\n\n\`\`\`sql\n${q.solution}\n\`\`\`` : `The answer is: ${answerText(q)}`;
  }
}
