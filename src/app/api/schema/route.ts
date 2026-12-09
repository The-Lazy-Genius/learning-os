import { getPack } from "@/lib/packs";
import { backend, introspect, sampleRows } from "@/lib/practice";

export const runtime = "nodejs";

/** Tables, columns and sample rows of a topic's dataset (for the table explorer). */
export async function GET(req: Request) {
  const pack = getPack(new URL(req.url).searchParams.get("topic") ?? "");
  if (!pack?.dataset) return Response.json({ tables: [], samples: {}, backend: backend() });
  try {
    const tables = introspect(pack);
    const samples: Record<string, unknown> = {};
    for (const t of tables) {
      try {
        samples[t.name] = await sampleRows(pack, t.name);
      } catch (e) {
        samples[t.name] = { error: (e as Error).message };
      }
    }
    return Response.json({ tables, samples, backend: backend() });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
