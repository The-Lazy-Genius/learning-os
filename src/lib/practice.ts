import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, getSetting } from "./db";
import { packs, Pack, Question } from "./packs";

/**
 * Running and grading answers.
 *
 * SQL questions run against their pack's dataset: a local SQLite copy by default,
 * or Supabase/Postgres when connected in Settings (each pack in its own schema,
 * lp_<pack>). Every learner query is read-only with a 3-second limit.
 * Choice and text questions are graded by rules — no model involved.
 */

export type Result = { columns: string[]; rows: unknown[][] };
export class SqlError extends Error {}

const MAX_ROWS = 500;

declare global {
  // eslint-disable-next-line no-var
  var __packDbs: Map<string, { db: Database.Database; mtime: number }> | undefined;
  // eslint-disable-next-line no-var
  var __pgPool: import("pg").Pool | undefined;
  // eslint-disable-next-line no-var
  var __pgPoolUrl: string | undefined;
}

// ---------- local SQLite per pack ----------

function sqlite(pack: Pack) {
  if (!pack.dataset) throw new SqlError("This topic has no dataset.");
  global.__packDbs ??= new Map();
  const src = path.join(pack.dir, pack.dataset);
  const mtime = fs.statSync(src).mtimeMs;
  const hit = global.__packDbs.get(pack.id);
  if (hit && hit.mtime === mtime) return hit.db;
  hit?.db.close();

  const dir = path.join(DATA_DIR, "packs");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${pack.id}.db`);
  const stampFile = file + ".stamp";
  const fresh = fs.existsSync(file) && fs.existsSync(stampFile) && fs.readFileSync(stampFile, "utf8") === String(mtime);
  if (!fresh) {
    fs.rmSync(file, { force: true });
    const w = new Database(file);
    w.exec(fs.readFileSync(src, "utf8"));
    w.close();
    fs.writeFileSync(stampFile, String(mtime));
  }
  const db = new Database(file, { readonly: true, fileMustExist: true });
  global.__packDbs.set(pack.id, { db, mtime });
  return db;
}

/** Tables and columns of a pack's dataset, for the table explorer + autocomplete. */
export function introspect(pack: Pack) {
  const db = sqlite(pack);
  const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all() as { name: string }[]).map((t) => t.name);
  return tables.map((name) => {
    const cols = db.prepare(`PRAGMA table_info("${name}")`).all() as { name: string; type: string; pk: number }[];
    const fks = db.prepare(`PRAGMA foreign_key_list("${name}")`).all() as { from: string; table: string; to: string }[];
    return {
      name,
      blurb: pack.tables?.[name] ?? "",
      columns: cols.map((c) => {
        const fk = fks.find((f) => f.from === c.name);
        return { name: c.name, type: `${(c.type || "any").toLowerCase().replace(/\(.*\)/, "")}${c.pk ? " · PK" : ""}`, ref: fk ? `${fk.table}.${fk.to}` : undefined };
      }),
    };
  });
}

// ---------- Supabase / Postgres ----------

export const pgUrl = () => getSetting("practiceDbUrl") || process.env.PRACTICE_DB_URL || "";
export const backend = () => (pgUrl() ? "supabase" : "local");
export const pgSchema = (pack: Pack) => `lp_${pack.id.replace(/-/g, "_")}`;

export async function pg(url = pgUrl()) {
  if (!global.__pgPool || global.__pgPoolUrl !== url) {
    await global.__pgPool?.end().catch(() => {});
    const { Pool, types } = await import("pg");
    types.setTypeParser(1082, (v: string) => v); // DATE stays 'YYYY-MM-DD'
    global.__pgPool = new Pool({ connectionString: url, max: 4, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false }, connectionTimeoutMillis: 8000 });
    global.__pgPoolUrl = url;
  }
  return global.__pgPool;
}

/** Settings → Test. Reports how many SQL topics are loaded. */
export async function pgTest(url: string) {
  const pool = await pg(url);
  const c = await pool.connect();
  try {
    const v = await c.query("SELECT version() v");
    const sqlPacks = packs().filter((p) => p.dataset);
    let loaded = 0;
    for (const p of sqlPacks) {
      const r = await c.query("SELECT COUNT(*)::int n FROM information_schema.tables WHERE table_schema=$1", [pgSchema(p)]);
      if (r.rows[0].n > 0) loaded++;
    }
    return { version: String(v.rows[0].v).split(" ").slice(0, 2).join(" "), loaded, total: sqlPacks.length };
  } finally {
    c.release();
  }
}

/** Settings → Load: every SQL topic into its own schema (replaces only those schemas). */
export async function pgLoad(url: string) {
  const pool = await pg(url);
  const c = await pool.connect();
  const done: string[] = [];
  try {
    for (const p of packs().filter((x) => x.dataset)) {
      const schema = pgSchema(p);
      await c.query("BEGIN");
      await c.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await c.query(`CREATE SCHEMA ${schema}`);
      await c.query(`SET LOCAL search_path TO ${schema}`);
      await c.query(fs.readFileSync(path.join(p.dir, p.dataset!), "utf8"));
      await c.query("COMMIT");
      done.push(p.title);
    }
    cache.clear();
    return done;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

// ---------- running SQL ----------

/** One read-only statement. */
function vet(sql: string) {
  const s = sql.trim().replace(/;\s*$/, "");
  if (!s) throw new SqlError("Write a query first.");
  if (s.includes(";")) throw new SqlError("Run one query at a time (remove the extra ;).");
  const body = s.replace(/^(\s*--[^\n]*\n)+/g, "").trim();
  if (/^(insert|update|delete|drop|alter|create|replace|truncate|attach|detach|pragma|vacuum|grant|revoke|copy)\b/i.test(body))
    throw new SqlError("Only SELECT queries can run here — this database is read-only.");
  return s;
}

export async function run(pack: Pack, sql: string): Promise<Result> {
  const s = vet(sql);
  if (backend() === "supabase") {
    const pool = await pg();
    const client = await pool.connect();
    try {
      await client.query("BEGIN READ ONLY");
      await client.query("SET LOCAL statement_timeout = 3000");
      await client.query(`SET LOCAL search_path TO ${pgSchema(pack)}`);
      const r = await client.query({ text: s, rowMode: "array" });
      await client.query("ROLLBACK");
      return { columns: r.fields.map((f) => f.name), rows: (r.rows as unknown[][]).slice(0, MAX_ROWS) };
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw new SqlError((e as Error).message);
    } finally {
      client.release();
    }
  }
  try {
    const st = sqlite(pack).prepare(s);
    if (!st.reader) throw new SqlError("Only SELECT queries can run here.");
    return { columns: st.columns().map((c) => c.name), rows: (st.raw(true).all() as unknown[][]).slice(0, MAX_ROWS) };
  } catch (e) {
    throw new SqlError((e as Error).message.replace(/^SqliteError:\s*/, ""));
  }
}

export async function sampleRows(pack: Pack, table: string) {
  if (!introspect(pack).some((t) => t.name === table)) throw new SqlError("Unknown table");
  return run(pack, `SELECT * FROM ${table} LIMIT 6`);
}

// ---------- grading ----------

function norm(v: unknown): string {
  if (v === null || v === undefined) return "∅";
  if (typeof v === "number" || (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim()))) return Number(v).toFixed(2);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim().toLowerCase();
}

/** Column order doesn't matter for beginners: compare each row's values as a set. */
export function rowKeys(r: Result) {
  return r.rows.map((row) => row.map(norm).sort().join(" | "));
}

const cache = new Map<string, Result>();
export async function expected(pack: Pack, q: Question) {
  const key = `${backend()}:${pack.id}:${q.id}`;
  if (!cache.has(key)) cache.set(key, await run(pack, q.solution!));
  return cache.get(key)!;
}

function diffCounts(g: string[], e: string[]) {
  const bag = new Map<string, number>();
  for (const x of e) bag.set(x, (bag.get(x) ?? 0) + 1);
  let extra = 0;
  for (const x of g) {
    const n = bag.get(x) ?? 0;
    if (n > 0) bag.set(x, n - 1);
    else extra++;
  }
  return { missing: [...bag.values()].reduce((a, b) => a + b, 0), extra };
}

export type SqlGrade = { correct: boolean; reason: string; expected: Result; missing: number; extra: number };

export async function gradeSql(pack: Pack, q: Question, got: Result): Promise<SqlGrade> {
  const exp = await expected(pack, q);
  if (got.columns.length !== exp.columns.length)
    return { correct: false, reason: `You returned ${got.columns.length} column${got.columns.length === 1 ? "" : "s"}; the question asks for ${exp.columns.length}.`, expected: exp, missing: exp.rows.length, extra: got.rows.length };
  const g = rowKeys(got);
  const e = rowKeys(exp);
  if (q.ordered) {
    if (g.length === e.length && g.every((x, i) => x === e[i])) return { correct: true, reason: "Exact match, in the right order.", expected: exp, missing: 0, extra: 0 };
    const sameSet = g.length === e.length && [...g].sort().join() === [...e].sort().join();
    return { correct: false, reason: sameSet ? "Right rows, wrong order." : "The rows don't match yet.", expected: exp, ...diffCounts(g, e) };
  }
  const d = diffCounts(g, e);
  if (!d.missing && !d.extra) return { correct: true, reason: "Exact match.", expected: exp, missing: 0, extra: 0 };
  return { correct: false, reason: `${d.missing} expected row${d.missing === 1 ? "" : "s"} missing, ${d.extra} extra.`, expected: exp, ...d };
}

const normText = (s: string, cs?: boolean) => {
  const t = s.trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "");
  return cs ? t : t.toLowerCase();
};

/** Choice + text grading. Deterministic. */
export function gradeSimple(q: Question, answer: string): { correct: boolean; reason: string } {
  if (q.type === "choice") {
    const ok = Number(answer) === q.answer;
    return { correct: ok, reason: ok ? "Correct." : "Not that one." };
  }
  if (!answer.trim()) return { correct: false, reason: "Type an answer first." };
  if (q.numeric) {
    const n = Number(answer.replace(/[, ]/g, ""));
    if (Number.isFinite(n) && Math.abs(n - q.numeric.value) <= (q.numeric.tolerance ?? 0)) return { correct: true, reason: "Correct." };
    if (!q.accept?.length) return { correct: false, reason: Number.isFinite(n) ? "Not quite — check your working." : "Answer with a number." };
  }
  const ok = (q.accept ?? []).some((a) => normText(a, q.caseSensitive) === normText(answer, q.caseSensitive));
  return { correct: ok, reason: ok ? "Correct." : "Not quite yet." };
}

/** Does this text give the answer away? Used by the hint guard for every type. */
export async function leaksAnswer(pack: Pack, q: Question, text: string) {
  if (q.type === "sql") {
    const blocks = [...text.matchAll(/```(?:sql)?\s*([\s\S]*?)```/gi)].map((m) => m[1]);
    const inline = text.match(/\b(SELECT|WITH)\b[\s\S]*?(;|$)/gi) ?? [];
    for (const sql of [...blocks, ...inline]) {
      try {
        if ((await gradeSql(pack, q, await run(pack, sql))).correct) return true;
      } catch {}
    }
    return false;
  }
  const t = ` ${normText(text)} `;
  const answers = q.type === "choice" ? [q.options![q.answer!]] : [...(q.accept ?? []), ...(q.numeric ? [String(q.numeric.value)] : [])];
  return answers.some((a) => {
    const n = normText(a);
    return n.length > 0 && (n.length >= 4 ? t.includes(n) : new RegExp(`[^a-z0-9]${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^a-z0-9]`).test(t));
  });
}
