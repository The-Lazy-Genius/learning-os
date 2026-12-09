"use client";
import { useEffect, useState } from "react";

type S = { ollama: { ok: boolean; hasModel: boolean; model: string }; db: { ok: boolean; backend: string } };

export function StatusPill() {
  const [s, setS] = useState<S | null>(null);
  useEffect(() => {
    const load = () => fetch("/api/status").then((r) => r.json()).then(setS).catch(() => {});
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);
  const dot = (ok: boolean | undefined) => <span className={`h-1.5 w-1.5 rounded-full ${ok === undefined ? "bg-fg-muted pulse" : ok ? "bg-ok" : "bg-crimson"}`} />;
  return (
    <div className="card px-3 py-2.5 space-y-1.5 text-xs">
      <div className="flex items-center gap-2 text-fg-dim">
        {dot(s ? s.ollama.ok && s.ollama.hasModel : undefined)} Ollama
        {s && s.ollama.ok && !s.ollama.hasModel && <span className="ml-auto text-ember truncate">pull {s.ollama.model}</span>}
        {s && !s.ollama.ok && <span className="ml-auto text-fg-muted">offline · hints still work</span>}
      </div>
      <div className="flex items-center gap-2 text-fg-dim">
        {dot(s?.db.ok)} Practice DB <span className="ml-auto text-fg-muted">{s?.db.backend}</span>
      </div>
    </div>
  );
}
