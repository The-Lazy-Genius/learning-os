"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Loader2 } from "lucide-react";
import { BRAND } from "@/lib/brand";

export default function Login() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const j = await (await fetch("/api/auth/enter", { method: "POST", body: JSON.stringify({ name }) })).json();
    setBusy(false);
    if (j.error) return setErr(j.error);
    router.push("/me");
  }

  return (
    <div className="grid min-h-[85vh] place-items-center">
      <div className="w-full max-w-md rise">
        <div className="label mb-3">
          {BRAND.product} · by {BRAND.owner}
        </div>
        <h1 className="font-brand text-5xl tracking-tight leading-[1.02] mb-3">
          Learn by <span className="hl text-ember">doing it</span>.
        </h1>
        <p className="text-fg-dim mb-8">Type your name to start. Use the same name next time to pick up where you left off.</p>
        <form onSubmit={go} className="space-y-4">
          <input className="input !text-lg !py-3.5" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          {err && <p className="text-sm text-ember">{err}</p>}
          <button className="btn btn-primary !px-6 !py-3 !text-base" disabled={busy || name.trim().length < 2}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : null} Start <ChevronRight size={17} />
          </button>
        </form>
      </div>
    </div>
  );
}
