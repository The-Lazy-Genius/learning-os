import fs from "node:fs";
import path from "node:path";

/**
 * TOPIC PACKS
 *
 * Every topic lives in content/packs/<id>/pack.json — no code changes needed to
 * add one. A pack defines skills (with a concept hint each) and questions of
 * three types:
 *   - "sql":    graded by running the learner's query on the pack's dataset
 *   - "choice": multiple choice, one correct option
 *   - "text":   short answer — accepted strings, or a number within a tolerance
 *
 * Packs carry content only. App name and branding are fixed in src/lib/brand.ts.
 * See CONTENT.md for the full format.
 */

export const PACK_DIR = path.join(process.cwd(), "content", "packs");

export type QType = "sql" | "choice" | "text";

export type Skill = { id: string; label: string; concept: string; example?: string };

export type Question = {
  id: string;
  skill: string;
  phase: "practice" | "test";
  type: QType;
  title: string;
  prompt: string;
  level: 1 | 2 | 3; // practice difficulty (default 1)
  form?: "A" | "B"; // test form
  // sql
  solution?: string;
  ordered?: boolean;
  // choice
  options?: string[];
  answer?: number; // index into options
  // text
  accept?: string[];
  numeric?: { value: number; tolerance?: number };
  caseSensitive?: boolean;
  // hints (practice) + feedback
  nudge?: string;
  skeleton?: string;
  explanation?: string;
};

export type Pack = {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  dataset?: string; // file inside the pack folder (SQL: CREATE TABLE + INSERT)
  tables?: Record<string, string>; // optional one-line descriptions for the table explorer
  skills: Skill[];
  questions: Question[];
  dir: string;
  hasSql: boolean;
};

export type PackError = { pack: string; message: string };

type Cache = { key: string; packs: Pack[]; errors: PackError[] };
declare global {
  // eslint-disable-next-line no-var
  var __packs: Cache | undefined;
}

const ID = /^[a-z0-9][a-z0-9-]{1,40}$/;

function stamp() {
  if (!fs.existsSync(PACK_DIR)) return "none";
  return fs
    .readdirSync(PACK_DIR)
    .map((d) => {
      const f = path.join(PACK_DIR, d, "pack.json");
      return fs.existsSync(f) ? `${d}:${fs.statSync(f).mtimeMs}` : "";
    })
    .join("|");
}

function validate(raw: unknown, dir: string, errors: PackError[]): Pack | null {
  const folder = path.basename(dir);
  const err = (m: string) => errors.push({ pack: folder, message: m });
  const p = raw as Partial<Pack> & { questions?: Partial<Question>[]; skills?: Partial<Skill>[] };
  if (!p || typeof p !== "object") return err("pack.json is not an object"), null;
  if (!p.id || !ID.test(p.id)) return err(`"id" must be lowercase letters, digits and dashes (got ${JSON.stringify(p.id)})`), null;
  if (!p.title) return err(`"title" is required`), null;
  if (!Array.isArray(p.skills) || !p.skills.length) return err(`"skills" must be a non-empty list`), null;
  if (!Array.isArray(p.questions) || !p.questions.length) return err(`"questions" must be a non-empty list`), null;

  const skills: Skill[] = [];
  for (const s of p.skills) {
    if (!s?.id || !s.label || !s.concept) {
      err(`every skill needs id, label and concept (${JSON.stringify(s?.id)})`);
      continue;
    }
    skills.push({ id: String(s.id), label: String(s.label), concept: String(s.concept), example: s.example ? String(s.example) : undefined });
  }
  const skillIds = new Set(skills.map((s) => s.id));
  const seen = new Set<string>();
  const questions: Question[] = [];
  let ok = true;
  for (const q of p.questions) {
    const where = `question ${JSON.stringify(q?.id)}`;
    if (!q?.id || seen.has(q.id)) {
      err(`${where}: missing or duplicate id`);
      ok = false;
      continue;
    }
    seen.add(q.id);
    if (!q.skill || !skillIds.has(q.skill)) err(`${where}: skill ${JSON.stringify(q.skill)} isn't in "skills"`), (ok = false);
    if (q.phase !== "practice" && q.phase !== "test") err(`${where}: phase must be "practice" or "test"`), (ok = false);
    if (!q.title || !q.prompt) err(`${where}: needs title and prompt`), (ok = false);
    const type = (q.type ?? "sql") as QType;
    if (type === "sql") {
      if (!q.solution) err(`${where}: sql questions need "solution"`), (ok = false);
      if (!p.dataset) err(`${where}: sql questions need a "dataset" file on the pack`), (ok = false);
    } else if (type === "choice") {
      if (!Array.isArray(q.options) || q.options.length < 2) err(`${where}: choice questions need 2+ "options"`), (ok = false);
      else if (typeof q.answer !== "number" || q.answer < 0 || q.answer >= q.options.length) err(`${where}: "answer" must be the index of the correct option (0-based)`), (ok = false);
    } else if (type === "text") {
      if (!(Array.isArray(q.accept) && q.accept.length) && typeof q.numeric?.value !== "number") err(`${where}: text questions need "accept" (list of answers) or "numeric": {"value": …}`), (ok = false);
    } else {
      err(`${where}: type must be "sql", "choice" or "text"`);
      ok = false;
    }
    if (q.phase === "test" && q.form !== "A" && q.form !== "B") err(`${where}: test questions need "form": "A" or "B"`), (ok = false);
    questions.push({ ...(q as Question), type, level: (q.level === 2 || q.level === 3 ? q.level : 1) as 1 | 2 | 3 });
  }
  if (!ok) return null;
  for (const s of skills) {
    if (!questions.some((q) => q.skill === s.id && q.phase === "practice")) err(`skill "${s.id}" has no practice questions`);
    for (const f of ["A", "B"]) if (!questions.some((q) => q.skill === s.id && q.phase === "test" && q.form === f)) err(`skill "${s.id}" has no test form ${f} question (solo round will skip it)`);
  }
  if (p.dataset && !fs.existsSync(path.join(dir, p.dataset))) return err(`dataset file "${p.dataset}" not found`), null;
  return {
    id: p.id,
    title: String(p.title),
    subtitle: p.subtitle ? String(p.subtitle) : undefined,
    description: p.description ? String(p.description) : undefined,
    dataset: p.dataset,
    tables: p.tables,
    skills,
    questions,
    dir,
    hasSql: questions.some((q) => q.type === "sql"),
  };
}

function load(): Cache {
  const key = stamp();
  if (global.__packs?.key === key) return global.__packs;
  const errors: PackError[] = [];
  const packs: Pack[] = [];
  if (fs.existsSync(PACK_DIR)) {
    for (const d of fs.readdirSync(PACK_DIR).sort()) {
      const dir = path.join(PACK_DIR, d);
      const f = path.join(dir, "pack.json");
      if (!fs.statSync(dir).isDirectory() || !fs.existsSync(f)) continue;
      try {
        const p = validate(JSON.parse(fs.readFileSync(f, "utf8")), dir, errors);
        if (p) {
          if (packs.some((x) => x.id === p.id)) errors.push({ pack: d, message: `duplicate pack id "${p.id}"` });
          else packs.push(p);
        }
      } catch (e) {
        errors.push({ pack: d, message: `pack.json isn't valid JSON: ${(e as Error).message}` });
      }
    }
  }
  global.__packs = { key, packs, errors };
  return global.__packs;
}

export const packs = () => load().packs;
export const packErrors = () => load().errors;
export const getPack = (id: string) => packs().find((p) => p.id === id);
export const defaultPackId = () => packs()[0]?.id ?? "";

export function question(pack: Pack, id: string) {
  return pack.questions.find((q) => q.id === id);
}
export const practiceOf = (p: Pack) => p.questions.filter((q) => q.phase === "practice");
export const testForm = (p: Pack, form: "A" | "B") => p.skills.map((s) => p.questions.find((q) => q.skill === s.id && q.phase === "test" && q.form === form)).filter((q): q is Question => !!q);
export const skillLabel = (p: Pack, id: string) => p.skills.find((s) => s.id === id)?.label ?? id;

/** What the browser may see about a question — never the answer. */
export function publicQuestion(q: Question) {
  return { id: q.id, title: q.title, prompt: q.prompt, skill: q.skill, level: q.level, type: q.type, ordered: !!q.ordered, options: q.type === "choice" ? q.options : undefined };
}

/** Full answer text for hint level 4 and the answer-bot. */
export function answerText(q: Question) {
  if (q.type === "sql") return q.solution!;
  if (q.type === "choice") return q.options![q.answer!];
  if (q.accept?.length) return q.accept[0];
  return String(q.numeric!.value);
}
