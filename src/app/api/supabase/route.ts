import { setSetting } from "@/lib/db";
import { pgLoad, pgTest, pgUrl } from "@/lib/practice";

export const runtime = "nodejs";

const clean = (u: unknown) => String(u ?? "").trim();
const valid = (u: string) => /^postgres(ql)?:\/\//.test(u);
const friendly = (e: unknown) => {
  const m = (e as Error).message || String(e);
  if (/ENOTFOUND|EAI_AGAIN/.test(m)) return "Couldn't find that host. Copy the connection string again from Supabase (use the Session pooler one).";
  if (/ENETUNREACH|EHOSTUNREACH/.test(m)) return "Network can't reach it. In Supabase → Connect, use the 'Session pooler' string (the direct one is IPv6-only).";
  if (/password authentication failed/.test(m)) return "Wrong password in the connection string. Replace [YOUR-PASSWORD] with your database password.";
  if (/timeout/i.test(m)) return "Connection timed out. Check your internet and that the project isn't paused in Supabase.";
  return m;
};

/** Settings actions for the Supabase practice database. The URL is saved only on this machine. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const action = String(b.action);
  const url = clean(b.url) || pgUrl();
  try {
    if (action === "disconnect") {
      setSetting("practiceDbUrl", "");
      return Response.json({ ok: true, message: "Back on the local SQLite databases." });
    }
    if (!valid(url)) return Response.json({ error: "Paste a connection string that starts with postgresql://" }, { status: 400 });
    if (action === "test") {
      const t = await pgTest(url);
      return Response.json({ ok: true, message: `Connected · ${t.version} · ${t.loaded}/${t.total} SQL topics loaded`, loaded: t.loaded === t.total });
    }
    if (action === "load") {
      const done = await pgLoad(url);
      return Response.json({ ok: true, message: `Loaded ${done.length} SQL topic${done.length === 1 ? "" : "s"}: ${done.join(", ")} (each in its own lp_… schema)` });
    }
    if (action === "use") {
      const t = await pgTest(url);
      if (t.loaded < t.total) return Response.json({ error: "Load the topic data first (Load datasets), then switch." }, { status: 400 });
      setSetting("practiceDbUrl", url);
      return Response.json({ ok: true, message: "Learners now query Supabase." });
    }
    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: friendly(e) }, { status: 400 });
  }
}
