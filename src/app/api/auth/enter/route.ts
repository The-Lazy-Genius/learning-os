import { createLearner, signIn } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Name-only sign-in (testing mode): type a name and go.
 * Same name again = same learner and progress. New name = new learner,
 * randomly assigned to a group (balanced).
 */
export async function POST(req: Request) {
  const { name } = (await req.json().catch(() => ({}))) as { name?: string };
  const n = String(name ?? "").trim().slice(0, 40);
  if (n.length < 2) return Response.json({ error: "Type a name (2+ letters)." }, { status: 400 });
  const existing = db().prepare("SELECT id, name FROM learners WHERE lower(trim(name))=lower(?) ORDER BY id LIMIT 1").get(n) as { id: number; name: string } | undefined;
  const l = existing ?? createLearner(n, "name login");
  await signIn(l.id);
  return Response.json({ ok: true, name: l.name, isNew: !existing });
}
