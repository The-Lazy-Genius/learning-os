"use client";
import { useEffect, useState } from "react";
import { Check, Loader2, Database, PlugZap, Upload, Unplug, CircleCheck, AlertTriangle } from "lucide-react";

type Status = { ollama: { ok: boolean; models: string[]; model: string; hasModel: boolean }; db: { ok: boolean; backend: string; error: string } };
type S = { textModel: string; retestDays: string; backend: string; practiceDbUrl: string };

export default function SettingsPage() {
  const [st, setSt] = useState<Status | null>(null);
  const [s, setS] = useState<S | null>(null);
  const [saved, setSaved] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = () => {
    fetch("/api/status").then((r) => r.json()).then(setSt);
    fetch("/api/settings").then((r) => r.json()).then(setS);
  };
  useEffect(load, []);

  async function supa(action: string) {
    setBusy(action);
    setMsg(null);
    const j = await (await fetch("/api/supabase", { method: "POST", body: JSON.stringify({ action, url }) })).json();
    setBusy("");
    setMsg(j.error ? { ok: false, text: j.error } : { ok: true, text: j.message });
    load();
  }

  if (!s) return <Loader2 className="animate-spin text-fg-muted" />;
  const models = Array.from(new Set([s.textModel, ...(st?.ollama.models ?? [])].filter(Boolean)));

  return (
    <div className="max-w-4xl space-y-6">
      <header className="rise">
        <div className="label mb-2">Settings</div>
        <h1 className="font-brand text-4xl tracking-tight">
          Runs <span className="hl text-ember">on your machine</span>.
        </h1>
      </header>

      <section className="card p-6">
        <div className="label mb-4">Coach & study design {st && (st.ollama.ok ? <span className="text-ok">· Ollama connected</span> : <span className="text-ember">· Ollama offline</span>)}</div>
        <div className="grid md:grid-cols-[1fr_200px_auto] gap-3 items-end">
          <label>
            <span className="label block mb-1.5">Hint model</span>
            <select className="input" value={s.textModel} onChange={(e) => setS({ ...s, textModel: e.target.value })}>
              {models.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="label block mb-1.5">Retest unlocks after (days)</span>
            <input className="input" type="number" min={0} value={s.retestDays} onChange={(e) => setS({ ...s, retestDays: e.target.value })} />
          </label>
          <button
            className="btn btn-primary"
            onClick={async () => {
              await fetch("/api/settings", { method: "POST", body: JSON.stringify({ textModel: s.textModel, retestDays: s.retestDays }) });
              setSaved(true);
              setTimeout(() => setSaved(false), 1500);
              load();
            }}
          >
            {saved && <Check size={15} />} Save
          </button>
        </div>
        <p className="mt-3 text-xs text-fg-muted">
          Set retest days to 0 to demo the full flow in one sitting; use 2–3 for the real retention test. If Ollama is off, the coach falls back to hand-written hints and the answer-bot shows the reference query.
        </p>
      </section>

      <section className="card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Database size={16} className="text-ember" />
          <div className="label">Practice database (SQL topics)</div>
          <span className={`chip ml-auto ${s.backend === "supabase" ? "text-ok border-ok/40" : ""}`}>{s.backend === "supabase" ? "Supabase (live)" : "Local SQLite"}</span>
        </div>
        {s.practiceDbUrl && <p className="text-xs font-mono text-fg-muted mb-4 break-all">{s.practiceDbUrl}</p>}
        {st && !st.db.ok && <p className="text-sm text-ember mb-4">Database error: {st.db.error}</p>}

        <ol className="space-y-1.5 text-sm text-fg-dim list-decimal pl-5 mb-5">
          <li>
            In Supabase, open your project → <b>Connect</b> → copy the <b>Session pooler</b> connection string.
          </li>
          <li>
            Paste it below and replace <code className="font-mono text-tungsten">[YOUR-PASSWORD]</code> with your database password.
          </li>
          <li>
            <b>Test</b> → <b>Load datasets</b> (each SQL topic gets its own <code className="font-mono text-tungsten">lp_…</code> schema; your other tables are untouched) → <b>Use Supabase</b>.
          </li>
        </ol>
        <input
          className="input font-mono text-xs"
          type="password"
          autoComplete="off"
          placeholder="Paste your Supabase Session pooler connection string"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <div className="mt-4 flex flex-wrap gap-3">
          <button className="btn" disabled={!!busy} onClick={() => supa("test")}>
            {busy === "test" ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} />} Test
          </button>
          <button className="btn" disabled={!!busy} onClick={() => supa("load")}>
            {busy === "load" ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Load datasets
          </button>
          <button className="btn btn-primary" disabled={!!busy} onClick={() => supa("use")}>
            {busy === "use" ? <Loader2 size={14} className="animate-spin" /> : <Database size={14} />} Use Supabase
          </button>
          {s.backend === "supabase" && (
            <button className="btn ml-auto" disabled={!!busy} onClick={() => supa("disconnect")}>
              <Unplug size={14} /> Back to local
            </button>
          )}
        </div>
        {msg && (
          <div className={`mt-4 flex items-start gap-2 text-sm ${msg.ok ? "text-ok" : "text-ember"}`}>
            {msg.ok ? <CircleCheck size={15} className="mt-0.5 shrink-0" /> : <AlertTriangle size={15} className="mt-0.5 shrink-0" />} {msg.text}
          </div>
        )}
        <p className="mt-4 text-xs text-fg-muted">
          The connection string is saved only in this app&apos;s local database on your PC, never sent anywhere else. Learner queries always run read-only with a 3-second limit.
        </p>
      </section>
    </div>
  );
}
