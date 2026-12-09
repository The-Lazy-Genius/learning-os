import crypto from "node:crypto";
import { cookies } from "next/headers";
import { Arm, db, newPin, nextArm } from "./db";

export const COOKIE = "los_learner";
export type Learner = { id: number; name: string; pin: string; arm: Arm; note: string | null; created_at: string };

export function createLearner(name: string, note?: string | null, arm?: Arm) {
  const a = arm ?? nextArm();
  const pin = newPin();
  const r = db().prepare("INSERT INTO learners (name, pin, arm, note) VALUES (?,?,?,?)").run(name.trim(), pin, a, note ?? null);
  return { id: Number(r.lastInsertRowid), name: name.trim(), pin, arm: a };
}

export function findLogin(name: string, pin: string) {
  return db().prepare("SELECT * FROM learners WHERE lower(trim(name))=lower(trim(?)) AND pin=?").get(name, pin.trim()) as Learner | undefined;
}

export async function signIn(learnerId: number) {
  const token = crypto.randomBytes(24).toString("hex");
  db().prepare("INSERT INTO tokens (token, learner_id) VALUES (?,?)").run(token, learnerId);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 60 });
}

export async function signOut() {
  const c = await cookies();
  const t = c.get(COOKIE)?.value;
  if (t) db().prepare("DELETE FROM tokens WHERE token=?").run(t);
  c.delete(COOKIE);
}

export async function currentLearner(): Promise<Learner | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  return (db().prepare("SELECT l.* FROM tokens t JOIN learners l ON l.id=t.learner_id WHERE t.token=?").get(t) as Learner | undefined) ?? null;
}

/**
 * Who may open a session: the learner who owns it, or the facilitator's browser
 * (no learner signed in). A different signed-in learner is refused.
 */
export async function canAccess(sessionLearnerId: number) {
  const me = await currentLearner();
  if (!me) return { ok: true as const, me: null };
  if (me.id === sessionLearnerId) return { ok: true as const, me };
  return { ok: false as const, me };
}
