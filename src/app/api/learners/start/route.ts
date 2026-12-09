import type { Kind } from "@/lib/db";
import { defaultPackId, getPack } from "@/lib/packs";
import { learnerState, startSession } from "@/lib/progress";

export const runtime = "nodejs";

/** Facilitator: open (or resume) the right next session for a learner, in a topic. */
export async function POST(req: Request) {
  const { learnerId, kind, topic } = (await req.json().catch(() => ({}))) as { learnerId?: number; kind?: Kind; topic?: string };
  if (!learnerId) return Response.json({ error: "learnerId required" }, { status: 400 });
  const pack = getPack(topic ?? "") ?? getPack(defaultPackId());
  if (!pack) return Response.json({ error: "No topics found." }, { status: 500 });
  try {
    return Response.json({ sessionId: startSession(learnerId, pack.id, kind ?? learnerState(learnerId, pack).next.kind ?? "practice") });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
