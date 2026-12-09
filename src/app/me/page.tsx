"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Flame, Zap, LogOut, Loader2, Lock, Trophy, Clock, BookOpen } from "lucide-react";
import { BRAND } from "@/lib/brand";

type Me = {
  name: string;
  xp: number;
  dayStreak: number;
  topics: { id: string; title: string; subtitle: string; skills: number; progress: number; started: boolean }[];
  topic: {
    id: string;
    title: string;
    description: string;
    skills: { id: string; label: string }[];
    state: {
      next: { kind: string | null; label: string; detail: string; sessionId?: number; unlocksAt?: string };
      sessions: { id: number; kind: string; stage: string; started_at: string; finished_at: string | null; xp: number }[];
    };
    mastery: Record<string, number | null>;
    scores: { id: number; kind: string; correct: number; total: number }[];
  };
};

const KIND: Record<string, string> = { study: "First session", practice: "Practice", retest: "Retest" };
const band = (m: number | null) => (m === null ? ["Not started", "text-fg-muted"] : m < 0.45 ? ["Learning", "text-tungsten"] : m < 0.8 ? ["Getting there", "text-phosphor"] : ["Solid", "text-ok"]);

export default function MePage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(
    (topic?: string) => {
      fetch(`/api/me${topic ? `?topic=${encodeURIComponent(topic)}` : ""}`)
        .then((r) => (r.status === 401 ? (router.replace("/login"), null) : r.json()))
        .then((j) => {
          if (!j) return;
          if (j.error) setErr(j.error);
          else setMe(j);
        });
    },
    [router],
  );
  useEffect(() => load(), [load]);

  if (!me) return <div className="grid min-h-[60vh] place-items-center">{err ? <p className="text-ember">{err}</p> : <Loader2 className="animate-spin text-fg-muted" />}</div>;
  const t = me.topic;
  const next = t.state.next;

  async function start() {
    setErr("");
    if (next.sessionId) return router.push(`/learn/${next.sessionId}`);
    setBusy(true);
    const j = await (await fetch("/api/me/start", { method: "POST", body: JSON.stringify({ kind: next.kind, topic: t.id }) })).json();
    setBusy(false);
    if (j.error) return setErr(j.error);
    router.push(`/learn/${j.sessionId}`);
  }

  const hrs = next.unlocksAt ? Math.ceil(Math.max(0, new Date(next.unlocksAt).getTime() - Date.now()) / 3600000) : 0;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-10 flex items-center gap-4">
        <div className="font-brand text-xl">
          {BRAND.wordmark[0]} <span className="hl text-ember">{BRAND.wordmark[1]}</span>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <span className="chip text-sm">
            <Zap size={13} className="text-tungsten" /> {me.xp} XP
          </span>
          <span className={`chip text-sm ${me.dayStreak ? "text-ember border-ember/40" : ""}`}>
            <Flame size={13} /> {me.dayStreak} day{me.dayStreak === 1 ? "" : "s"}
          </span>
          <button
            className="btn !py-1.5 !px-3 !text-xs"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              router.push("/login");
            }}
          >
            <LogOut size={13} /> Sign out
          </button>
        </div>
      </div>

      <header className="mb-8 rise">
        <div className="label mb-3">Welcome back</div>
        <h1 className="font-brand text-5xl tracking-tight">
          Hey {me.name}, <span className="hl text-ember">ready?</span>
        </h1>
      </header>

      {me.topics.length > 1 && (
        <section className="mb-6">
          <div className="label mb-3">Topics</div>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {me.topics.map((x) => (
              <button
                key={x.id}
                onClick={() => load(x.id)}
                className={`min-w-[220px] text-left rounded-2xl border px-4 py-3 transition-all ${x.id === t.id ? "border-ember bg-crimson/10" : "border-line bg-surface/60 hover:border-line-strong"}`}
              >
                <div className="flex items-center gap-2 text-sm">
                  <BookOpen size={14} className={x.id === t.id ? "text-ember" : "text-fg-muted"} /> {x.title}
                </div>
                {x.subtitle && <div className="text-[11px] text-fg-muted mt-0.5">{x.subtitle}</div>}
                <div className="mt-2 h-1 rounded-full bg-surface-2 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-crimson to-tungsten" style={{ width: `${x.progress * 100}%` }} />
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="card p-7 mb-6 relative overflow-hidden rise" style={{ ["--delay" as string]: "60ms" }}>
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-crimson/20 blur-3xl" />
        <div className="label mb-3">Up next · {t.title}</div>
        <div className="flex flex-wrap items-end gap-6">
          <div>
            <div className="font-brand text-3xl">{next.label}</div>
            <div className="text-fg-dim mt-1">{next.detail}</div>
          </div>
          <button className="btn btn-primary ml-auto !px-6 !py-3 !text-base relative z-10" disabled={busy} onClick={start}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : null} {next.sessionId ? "Continue" : "Start"} <ChevronRight size={17} />
          </button>
        </div>
        {next.unlocksAt && (
          <div className="mt-5 flex items-center gap-2 text-sm text-fg-dim">
            <Lock size={14} className="text-tungsten" /> Retest unlocks in about {hrs} hour{hrs === 1 ? "" : "s"}. It checks what stuck.
          </div>
        )}
        {err && <p className="mt-3 text-sm text-ember">{err}</p>}
      </section>

      <section className="grid md:grid-cols-[1.4fr_1fr] gap-6">
        <div className="card p-6 rise" style={{ ["--delay" as string]: "120ms" }}>
          <div className="label mb-5">Your skills</div>
          <div className="space-y-4">
            {t.skills.map((s) => {
              const m = t.mastery[s.id];
              const [label, tone] = band(m);
              return (
                <div key={s.id}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span>{s.label}</span>
                    <span className={`text-xs ${tone}`}>{label}</span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-crimson to-tungsten transition-all duration-1000" style={{ width: `${(m ?? 0) * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-5 text-xs text-fg-muted">Skills grow fastest when you solve without help. Practice picks harder questions where you&apos;re solid.</p>
        </div>

        <div className="space-y-6">
          <div className="card p-6 rise" style={{ ["--delay" as string]: "180ms" }}>
            <div className="label mb-4">Solo scores</div>
            {t.scores.length === 0 ? (
              <p className="text-sm text-fg-muted">Your first solo round comes at the end of your first session.</p>
            ) : (
              <div className="space-y-3">
                {t.scores.map((s) => (
                  <div key={s.id} className="flex items-center gap-3">
                    <Trophy size={16} className="text-tungsten" />
                    <span className="text-sm">{s.kind === "retest" ? "Retest" : "First solo round"}</span>
                    <span className="ml-auto font-brand text-2xl">
                      {s.correct ?? 0}
                      <span className="text-fg-muted text-base">/{s.total}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="card p-6 rise" style={{ ["--delay" as string]: "240ms" }}>
            <div className="label mb-4">History</div>
            <ul className="space-y-2.5 text-sm">
              {t.state.sessions.slice(0, 8).map((s) => (
                <li key={s.id} className="flex items-center gap-3">
                  <Clock size={13} className="text-fg-muted" />
                  <span>{KIND[s.kind] ?? s.kind}</span>
                  <span className="text-xs text-fg-muted">{new Date(s.started_at + "Z").toLocaleDateString()}</span>
                  <span className="ml-auto font-mono text-xs text-fg-dim">{s.stage === "done" ? `+${s.xp} XP` : "in progress"}</span>
                </li>
              ))}
              {t.state.sessions.length === 0 && <li className="text-fg-muted">Nothing yet.</li>}
            </ul>
          </div>
        </div>
      </section>
      <BrandFooter />
    </div>
  );
}

function BrandFooter() {
  return (
    <p className="mt-12 text-center text-[11px] text-fg-muted">
      {BRAND.product} by {BRAND.owner}
    </p>
  );
}
