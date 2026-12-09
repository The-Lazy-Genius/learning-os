import { currentLearner } from "@/lib/auth";
import type { Kind } from "@/lib/db";
import { startSession } from "@/lib/progress";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const me = await currentLearner();
  if (!me) return Response.json({ error: "Not signed in" }, { status: 401 });
  const { kind, topic } = (await req.json().catch(() => ({}))) as { kind?: Kind; topic?: string };
  try {
    return Response.json({ sessionId: startSession(me.id, String(topic ?? ""), kind ?? "study") });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
