import { packErrors, packs } from "@/lib/packs";
import { backend, run } from "@/lib/practice";
import { ollamaStatus } from "@/lib/ollama";

export const runtime = "nodejs";

export async function GET() {
  const sqlPack = packs().find((p) => p.dataset);
  let db = { ok: true, backend: backend(), error: "" };
  if (sqlPack) {
    try {
      await run(sqlPack, "SELECT 1");
    } catch (e) {
      db = { ok: false, backend: backend(), error: (e as Error).message };
    }
  }
  return Response.json({ ollama: await ollamaStatus(), db, topics: packs().length, topicErrors: packErrors().length });
}
