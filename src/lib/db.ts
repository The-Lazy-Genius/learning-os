import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export const DATA_DIR = path.join(process.cwd(), "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

declare global {
  // eslint-disable-next-line no-var
  var __learnDb: Database.Database | undefined;
}

export type Arm = "tutor" | "answerbot";
export type Stage = "intro" | "practice" | "mood1" | "test" | "mood2" | "done";
/** study = practice + immediate test (form A) · practice = extra practice only · retest = delayed test (form B) only */
export type Kind = "study" | "practice" | "retest";

function open() {
  const db = new Database(path.join(DATA_DIR, "learning-os.db"));
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS learners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      pin TEXT NOT NULL,
      arm TEXT NOT NULL,                -- tutor | answerbot
      note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS tokens (
      token TEXT PRIMARY KEY,
      learner_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      learner_id INTEGER NOT NULL,
      pack_id TEXT NOT NULL DEFAULT 'sql-lazy-shop',
      kind TEXT NOT NULL DEFAULT 'study',
      stage TEXT NOT NULL DEFAULT 'intro',
      xp INTEGER NOT NULL DEFAULT 0,
      streak INTEGER NOT NULL DEFAULT 0,
      best_streak INTEGER NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      test_started_at TEXT,
      finished_at TEXT
    );
    CREATE TABLE IF NOT EXISTS session_questions (
      session_id INTEGER NOT NULL,
      position INTEGER NOT NULL,
      question_id TEXT NOT NULL,
      phase TEXT NOT NULL,              -- practice | test
      PRIMARY KEY (session_id, question_id)
    );
    CREATE TABLE IF NOT EXISTS qstate (
      session_id INTEGER NOT NULL,
      question_id TEXT NOT NULL,
      opened_at INTEGER,
      solved INTEGER NOT NULL DEFAULT 0,
      solved_at INTEGER,
      attempts INTEGER NOT NULL DEFAULT 0,
      hint_level INTEGER NOT NULL DEFAULT 0,   -- highest hint seen (0 none .. 4 full answer)
      bot_msgs INTEGER NOT NULL DEFAULT 0,     -- answer-bot / ask-coach messages
      borrowed INTEGER NOT NULL DEFAULT 0,     -- saw a full answer
      skipped INTEGER NOT NULL DEFAULT 0,
      final_sql TEXT,
      PRIMARY KEY (session_id, question_id)
    );
    CREATE TABLE IF NOT EXISTS attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      question_id TEXT NOT NULL,
      kind TEXT NOT NULL,               -- run | submit
      sql TEXT NOT NULL,
      ok INTEGER,
      error TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS hints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      question_id TEXT NOT NULL,
      level INTEGER NOT NULL,
      source TEXT NOT NULL,             -- llm | authored | guard
      text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS chats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      question_id TEXT NOT NULL,
      role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS moods (
      session_id INTEGER NOT NULL,
      phase TEXT NOT NULL,              -- after_practice | after_test
      enjoy INTEGER, more INTEGER, bored INTEGER, confident INTEGER,
      PRIMARY KEY (session_id, phase)
    );
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  // Migration: older databases had no topic column.
  const cols = (db.prepare("PRAGMA table_info(sessions)").all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes("pack_id")) db.exec("ALTER TABLE sessions ADD COLUMN pack_id TEXT NOT NULL DEFAULT 'sql-lazy-shop'");
  return db;
}

export function db() {
  if (!global.__learnDb) global.__learnDb = open();
  return global.__learnDb;
}

export const DEFAULTS = {
  textModel: "llama3.1",
  retestDays: "2", // days after the first session before the delayed retest unlocks
  practiceDbUrl: "", // Supabase / Postgres connection string (stays on this machine)
};
type Key = keyof typeof DEFAULTS;

export function getSetting(key: Key) {
  const r = db().prepare("SELECT value FROM settings WHERE key=?").get(key) as { value: string } | undefined;
  return r?.value ?? DEFAULTS[key];
}
export function setSetting(key: Key, value: string) {
  db().prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, value);
}

/** Balanced random assignment: whichever group is smaller; coin flip on ties. */
export function nextArm(): Arm {
  const rows = db().prepare("SELECT arm, COUNT(*) n FROM learners GROUP BY arm").all() as { arm: Arm; n: number }[];
  const t = rows.find((r) => r.arm === "tutor")?.n ?? 0;
  const a = rows.find((r) => r.arm === "answerbot")?.n ?? 0;
  if (t === a) return Math.random() < 0.5 ? "tutor" : "answerbot";
  return t < a ? "tutor" : "answerbot";
}

export function newPin() {
  return String(Math.floor(1000 + Math.random() * 9000));
}
