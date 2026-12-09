import { getSetting } from "./db";

const OLLAMA = process.env.OLLAMA_URL || "http://127.0.0.1:11434";

export async function chat(system: string, messages: { role: "user" | "assistant"; content: string }[], temperature = 0.4): Promise<string> {
  const r = await fetch(`${OLLAMA}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: getSetting("textModel"),
      messages: [{ role: "system", content: system }, ...messages],
      stream: false,
      options: { temperature, num_ctx: 4096 },
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) throw new Error(`Ollama ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = (await r.json()) as { message: { content: string } };
  return j.message.content.trim();
}

export async function ollamaStatus() {
  try {
    const r = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(2500) });
    const j = (await r.json()) as { models: { name: string }[] };
    const models = j.models.map((m) => m.name);
    const want = getSetting("textModel");
    return { ok: true, models, model: want, hasModel: models.some((m) => m === want || m.split(":")[0] === want) };
  } catch {
    return { ok: false, models: [] as string[], model: getSetting("textModel"), hasModel: false };
  }
}
