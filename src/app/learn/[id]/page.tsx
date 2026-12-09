"use client";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import {
  Play,
  Check,
  Lock,
  Unlock,
  Sparkles,
  Flame,
  Zap,
  Send,
  SkipForward,
  Copy,
  Database,
  ChevronRight,
  Loader2,
  AlertTriangle,
  Bot,
  GraduationCap,
  PartyPopper,
  Timer,
  CircleDot,
} from "lucide-react";
import { SqlEditor } from "@/components/SqlEditor";
import { SchemaExplorer } from "@/components/SchemaExplorer";
import { ResultDiff, ResultTable, Result } from "@/components/ResultTable";
import { BRAND } from "@/lib/brand";

type Unlock = { level: number; available: boolean; needAttempts: number; waitSecs: number; why: string } | null;
type Q = {
  id: string;
  title: string;
  prompt: string;
  skill: string;
  skillLabel: string;
  type: "sql" | "choice" | "text";
  options?: string[];
  savedAnswer: string | null;
  level: number;
  ordered: boolean;
  solved: boolean;
  answered: boolean;
  skipped: boolean;
  attempts: number;
  hintLevel: number;
  borrowed: boolean;
  unlock: Unlock;
  hints: { level: number; text: string; source: string }[];
  chat: { role: string; text: string }[];
};
type View = {
  pack: { id: string; title: string; hasSql: boolean };
  session: { id: number; kind: "study" | "practice" | "retest"; stage: "intro" | "practice" | "mood1" | "test" | "mood2" | "done"; xp: number; streak: number; best_streak: number; name: string; arm: "tutor" | "answerbot" };
  questions: Q[];
  results: { id: string; title: string; correct: boolean; answered: boolean; unaided: boolean }[] | null;
};
type RunOut = {
  result?: Result;
  error?: string;
  sqlError?: boolean;
  grade?: { correct: boolean; reason: string; explanation?: string };
  expected?: Result;
  gotKeys?: string[];
  expKeys?: string[];
  xp?: { gained: number; streak: number; unaided: boolean } | null;
  submitted?: boolean;
};

const LEVELS = ["", "Nudge", "Concept", "Skeleton", "Full answer"];
const LEVEL_DESC = ["", "Where to look", "The idea, on an example", "A partial answer", "Costs XP"];

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json();
}

export default function LearnPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const base = `/api/session/${id}`;
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const r = await fetch(`${base}/view`);
    const j = await r.json();
    if (j.error) setErr(j.error);
    else setV(j);
    return j as View;
  }, [base]);
  useEffect(() => {
    load();
  }, [load]);

  if (err) return <Center>{err}</Center>;
  if (!v) return <Center><Loader2 className="animate-spin text-fg-muted" /></Center>;
  const { stage } = v.session;

  const advance = async () => {
    const j = await post(`${base}/advance`, {});
    if (j.error) return alert(j.error);
    setV(j);
  };

  return (
    <div className="mx-auto max-w-[1500px]">
      <TopBar v={v} />
      {stage === "intro" && <Intro v={v} onStart={advance} />}
      {(stage === "practice" || stage === "test") && <Work key={stage} v={v} base={base} reload={load} onFinish={advance} />}
      {(stage === "mood1" || stage === "mood2") && <Mood key={stage} base={base} stage={stage} kind={v.session.kind} onDone={advance} />}
      {stage === "done" && <Done v={v} />}
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-[60vh] place-items-center text-fg-dim">{children}</div>;
}

function TopBar({ v }: { v: View }) {
  const s = v.session;
  const all: Record<string, [string, string][]> = {
    study: [["practice", "Practice"], ["mood1", "Check-in"], ["test", "Solo round"], ["mood2", "Check-in"], ["done", "Done"]],
    practice: [["practice", "Practice"], ["mood1", "Check-in"], ["done", "Done"]],
    retest: [["test", "Solo retest"], ["mood2", "Check-in"], ["done", "Done"]],
  };
  const steps = all[s.kind];
  const idx = steps.findIndex(([k]) => k === s.stage);
  return (
    <div className="mb-8 flex flex-wrap items-center gap-4">
      <div className="font-brand text-xl">
        {BRAND.wordmark[0]} <span className="hl text-ember">{BRAND.wordmark[1]}</span>
      </div>
      <div className="hidden md:flex items-center gap-1.5 ml-6">
        {steps.map(([k, l], i) => (
          <div key={k + i} className="flex items-center gap-1.5">
            <span className={`text-xs px-2.5 py-1 rounded-full ${i === idx ? "bg-surface-2 text-fg ring-1 ring-line-strong" : i < idx ? "text-ok" : "text-fg-muted"}`}>
              {i < idx && <Check size={11} className="inline mr-1" />}
              {l}
            </span>
            {i < steps.length - 1 && <ChevronRight size={12} className="text-fg-muted" />}
          </div>
        ))}
      </div>
      <div className="ml-auto flex items-center gap-3">
        <span className="chip text-sm">
          <Zap size={13} className="text-tungsten" /> {s.xp} XP
        </span>
        <span className={`chip text-sm ${s.streak > 0 ? "border-ember/50 text-ember" : ""}`}>
          <Flame size={13} /> {s.streak}
        </span>
        <a href="/me" className="text-sm text-fg-dim hover:text-fg">{s.name}</a>
      </div>
    </div>
  );
}

function Intro({ v, onStart }: { v: View; onStart: () => void }) {
  const tutor = v.session.arm === "tutor";
  const kind = v.session.kind;
  const help = tutor
    ? "A coach gives hints, not answers. Try first; more help unlocks as you go."
    : "An AI assistant helps. Ask it anything; it can write queries for you.";
  const cards: [string, string, string][] =
    kind === "study"
      ? [
          ["01", "Practice", `6 questions. ${help}`],
          ["02", "Quick check-in", "4 taps on how it felt. No wrong answers."],
          ["03", "Solo round", "6 new questions. The assistant switches off. Just you, the editor and the tables."],
        ]
      : kind === "practice"
        ? [
            ["01", "Practice", `6 fresh questions matched to your level. ${help}`],
            ["02", "Quick check-in", "4 taps on how it felt."],
            ["03", "Level up", "Your skill bars update. Harder questions unlock where you're solid."],
          ]
        : [
            ["01", "Solo retest", "6 new questions, assistant off. This shows what stuck since last time."],
            ["02", "Run freely", "Run your query as often as you like, then submit."],
            ["03", "Quick check-in", "Then your score."],
          ];
  const title = kind === "retest" ? ["What ", "stuck", "?"] : kind === "practice" ? ["Back for ", "more", "."] : ["Learn by ", "doing it", "."];
  return (
    <div className="mx-auto max-w-3xl py-10 rise">
      <div className="label mb-4">Welcome, {v.session.name}</div>
      <h1 className="font-brand text-5xl md:text-6xl tracking-tight leading-[1.02]">
        {title[0]}<span className="hl text-ember">{title[1]}</span>{title[2]}
      </h1>
      <p className="mt-6 text-lg text-fg-dim leading-relaxed">
        Topic: <b className="text-fg">{v.pack.title}</b>. {kind === "study" ? "No experience needed. About 20 minutes." : "About 10 minutes."}
      </p>
      <div className="mt-10 grid md:grid-cols-3 gap-4">
        {cards.map(([n, t, d], i) => (
          <div key={n} className="card p-5 rise" style={{ ["--delay" as string]: `${i * 90}ms` }}>
            <div className="font-mono text-xs text-ember mb-3">{n}</div>
            <div className="font-brand text-xl mb-2">{t}</div>
            <p className="text-sm text-fg-dim leading-relaxed">{d}</p>
          </div>
        ))}
      </div>
      <div className="mt-8 card p-5 text-sm text-fg-dim flex gap-3">
        <Sparkles size={16} className="text-tungsten shrink-0 mt-0.5" />
        <span>
          Earn XP for every answer — more when you solve it on your own. Keep a <Flame size={12} className="inline text-ember" /> streak going. Press <kbd className="chip">Ctrl</kbd> +{" "}
          <kbd className="chip">Enter</kbd> to run.
        </span>
      </div>
      <button className="btn btn-primary mt-10 !px-7 !py-3.5 !text-base" onClick={onStart}>
        Let&apos;s go <ChevronRight size={18} />
      </button>
    </div>
  );
}

function Work({ v, base, reload, onFinish }: { v: View; base: string; reload: () => Promise<View>; onFinish: () => void }) {
  const isTest = v.session.stage === "test";
  const tutor = v.session.arm === "tutor";
  const qs = v.questions;
  const firstOpen = Math.max(0, qs.findIndex((q) => !(isTest ? q.answered : q.solved || q.skipped)));
  const [cur, setCur] = useState(firstOpen);
  const q = qs[cur];
  const storeKey = `los-${v.session.id}`;
  // The learner's current answer per question: SQL text, option index, or typed answer.
  const [sql, setSql] = useState<Record<string, string>>(() => {
    let saved: Record<string, string> = {};
    try {
      saved = JSON.parse(localStorage.getItem(storeKey) || "{}");
    } catch {}
    for (const x of qs) if (x.savedAnswer && saved[x.id] === undefined) saved[x.id] = x.savedAnswer;
    return saved;
  });
  const [schemaMap, setSchemaMap] = useState<Record<string, string[]>>({});
  const [out, setOut] = useState<Record<string, RunOut>>({});
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState<{ n: number; key: number } | null>(null);
  const [showSchema, setShowSchema] = useState(true);
  const viewRef = useRef<EditorView | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storeKey, JSON.stringify(sql));
    } catch {}
  }, [sql, storeKey]);
  useEffect(() => {
    if (q?.id) post(`${base}/open`, { qid: q.id });
  }, [q?.id, base]);

  const insert = (text: string) => {
    const view = viewRef.current;
    if (!view) return setSql((s) => ({ ...s, [q.id]: (s[q.id] ?? "") + text }));
    const { from, to } = view.state.selection.main;
    view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } });
    view.focus();
  };

  const runIt = useCallback(
    async (submit = false) => {
      if (!q) return;
      setBusy(true);
      const j: RunOut = await post(`${base}/answer`, { qid: q.id, answer: sql[q.id] ?? "", submit });
      setOut((o) => ({ ...o, [q.id]: j }));
      setBusy(false);
      if (j.xp?.gained) setPop({ n: j.xp.gained, key: Date.now() });
      await reload();
    },
    [q, sql, base, reload],
  );

  const done = qs.filter((x) => (isTest ? x.answered : x.solved || x.skipped)).length;
  const o = q ? out[q.id] : undefined;
  const canFinish = isTest ? true : done === qs.length;

  return (
    <div className="grid lg:grid-cols-[230px_1fr] xl:grid-cols-[230px_1fr_380px] gap-6">
      {/* Question list */}
      <aside className="space-y-2">
        <div className="label mb-3 flex items-center gap-2">
          {isTest ? <Timer size={12} /> : <GraduationCap size={12} />} {isTest ? "Solo round" : "Practice"} · {done}/{qs.length}
        </div>
        <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden mb-4">
          <div className="h-full bg-gradient-to-r from-crimson to-tungsten transition-all duration-700" style={{ width: `${(done / qs.length) * 100}%` }} />
        </div>
        {qs.map((x, i) => {
          const state = isTest ? (x.answered ? "answered" : "") : x.solved ? "solved" : x.skipped ? "skipped" : "";
          return (
            <button
              key={x.id}
              onClick={() => setCur(i)}
              className={`w-full text-left rounded-xl px-3 py-2.5 transition-all border ${i === cur ? "bg-surface-2 border-line-strong" : "border-transparent hover:bg-surface"}`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`grid h-5 w-5 place-items-center rounded-full text-[10px] font-mono ${state === "solved" ? "bg-ok/20 text-ok" : state === "answered" ? "bg-phosphor/20 text-phosphor" : state === "skipped" ? "bg-surface-2 text-fg-muted" : i === cur ? "bg-crimson text-white" : "bg-surface-2 text-fg-dim"}`}
                >
                  {state === "solved" || state === "answered" ? <Check size={11} /> : i + 1}
                </span>
                <span className={`text-sm truncate ${i === cur ? "text-fg" : "text-fg-dim"}`}>{x.title}</span>
              </div>
              <div className="ml-7 text-[10px] text-fg-muted mt-0.5 flex items-center gap-1.5">
                {x.skillLabel}
                {!isTest && (
                  <span className="flex gap-0.5" title={`Difficulty ${x.level}/3`}>
                    {[1, 2, 3].map((n) => (
                      <i key={n} className={`h-1 w-1 rounded-full ${n <= x.level ? "bg-tungsten" : "bg-surface-2"}`} />
                    ))}
                  </span>
                )}
              </div>
            </button>
          );
        })}
        <button className={`btn w-full justify-center mt-4 ${canFinish ? "btn-primary" : ""}`} disabled={!canFinish} onClick={() => {
          if (isTest && done < qs.length && !confirm(`${qs.length - done} question(s) not submitted. Finish anyway?`)) return;
          onFinish();
        }}>
          {isTest ? (v.session.kind === "retest" ? "Finish retest" : "Finish solo round") : "Finish practice"} <ChevronRight size={15} />
        </button>
        {!canFinish && <p className="text-[11px] text-fg-muted text-center">Solve or skip all {qs.length} to continue</p>}
      </aside>

      {/* Workspace */}
      {q && (
        <section className="min-w-0 space-y-5">
          <div className="card p-6 relative overflow-hidden rise" key={q.id}>
            <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-crimson/15 blur-3xl" />
            <div className="label mb-3">
              Question {cur + 1} · {q.skillLabel}
            </div>
            <h2 className="font-brand text-2xl md:text-[1.75rem] leading-snug tracking-tight max-w-3xl">{q.prompt}</h2>
            {q.type === "sql" && q.ordered && <p className="mt-3 text-xs text-tungsten">Row order matters for this one.</p>}
          </div>

          <div className="space-y-3">
            {q.type === "sql" && (
              <SqlEditor
                value={sql[q.id] ?? ""}
                onChange={(val) => setSql((s) => ({ ...s, [q.id]: val }))}
                onRun={() => runIt(false)}
                blockPaste={tutor && q.borrowed && !isTest}
                onView={(vw) => (viewRef.current = vw)}
                schema={schemaMap}
              />
            )}
            {q.type === "choice" && (
              <div className="grid gap-3">
                {q.options!.map((opt, i) => {
                  const on = sql[q.id] === String(i);
                  return (
                    <button
                      key={i}
                      disabled={!isTest && q.solved}
                      onClick={() => setSql((s) => ({ ...s, [q.id]: String(i) }))}
                      className={`flex items-center gap-4 rounded-2xl border px-5 py-4 text-left transition-all ${on ? "border-ember bg-crimson/10" : "border-line bg-surface/60 hover:border-line-strong"}`}
                    >
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-mono text-sm ${on ? "bg-crimson text-white" : "bg-surface-2 text-fg-dim"}`}>{String.fromCharCode(65 + i)}</span>
                      <span className="text-[15px]">{opt}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {q.type === "text" && (
              <input
                className="input !text-lg !py-3.5"
                placeholder="Type your answer…"
                value={sql[q.id] ?? ""}
                disabled={!isTest && q.solved}
                onChange={(e) => setSql((s) => ({ ...s, [q.id]: e.target.value }))}
                onKeyDown={(e) => e.key === "Enter" && runIt(isTest)}
                onPaste={(e) => tutor && q.borrowed && !isTest && e.preventDefault()}
              />
            )}
            <div className="flex flex-wrap items-center gap-3">
              {q.type === "sql" && (
                <button className="btn btn-primary" disabled={busy || (!isTest && q.solved)} onClick={() => runIt(false)}>
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} {isTest ? "Run" : "Run & check"}
                </button>
              )}
              {q.type !== "sql" && !isTest && (
                <button className="btn btn-primary" disabled={busy || q.solved || !(sql[q.id] ?? "").trim()} onClick={() => runIt(false)}>
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Check
                </button>
              )}
              {isTest && (
                <button className={`btn ${q.type === "sql" ? "" : "btn-primary"}`} disabled={busy || !(sql[q.id] ?? "").trim()} onClick={() => runIt(true)}>
                  <Send size={15} /> {q.answered ? "Re-submit answer" : "Submit answer"}
                </button>
              )}
              {!isTest && !q.solved && !q.skipped && q.attempts >= (q.type === "choice" ? 1 : 2) && (
                <button
                  className="btn"
                  onClick={async () => {
                    await post(`${base}/skip`, { qid: q.id });
                    await reload();
                    if (cur < qs.length - 1) setCur(cur + 1);
                  }}
                >
                  <SkipForward size={15} /> Skip
                </button>
              )}
              {q.type === "sql" && (
                <button className="btn ml-auto" onClick={() => setShowSchema((x) => !x)}>
                  <Database size={15} /> {showSchema ? "Hide" : "Show"} tables
                </button>
              )}
              {tutor && q.borrowed && !isTest && q.type !== "choice" && <span className="text-xs text-tungsten">Paste is off: type it to remember it.</span>}
            </div>
          </div>

          {/* Feedback */}
          {o?.error && (
            <div className="card p-4 border-crimson/40 flex gap-3 text-sm rise">
              <AlertTriangle size={16} className="text-ember shrink-0 mt-0.5" />
              <div>
                <div className="text-fg">{q.type === "sql" ? "That query didn't run." : "Something went wrong."}</div>
                <div className="font-mono text-xs text-fg-dim mt-1">{o.error}</div>
              </div>
            </div>
          )}
          {o?.grade && (
            <div className={`card p-5 rise ${o.grade.correct ? "!border-ok/40" : ""}`}>
              <div className="flex items-center gap-3 mb-4">
                {o.grade.correct ? (
                  <>
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-ok/15 text-ok burst">
                      <PartyPopper size={18} />
                    </span>
                    <div>
                      <div className="font-brand text-xl">Nailed it.</div>
                      <div className="text-xs text-fg-muted">
                        {o.grade.reason}
                        {o.xp && ` · +${o.xp.gained} XP${o.xp.unaided ? " · solved on your own" : ""}`}
                      </div>
                    </div>
                    {cur < qs.length - 1 && (
                      <button className="btn btn-primary ml-auto" onClick={() => setCur(cur + 1)}>
                        Next <ChevronRight size={15} />
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-crimson/15 text-ember">
                      <CircleDot size={18} />
                    </span>
                    <div>
                      <div className="font-brand text-xl">Close — not yet.</div>
                      <div className="text-xs text-fg-muted">{o.grade.reason}</div>
                    </div>
                  </>
                )}
              </div>
              {o.grade.correct && o.grade.explanation && <p className="text-sm text-fg-dim">{o.grade.explanation}</p>}
              {o.result && o.expected && o.gotKeys && o.expKeys && <ResultDiff got={o.result} exp={o.expected} gotKeys={o.gotKeys} expKeys={o.expKeys} />}
            </div>
          )}
          {isTest && q.type !== "sql" && o?.submitted && (
            <div className="card p-4 text-sm text-phosphor flex items-center gap-2 rise">
              <Check size={14} /> Answer saved. You can change it until you finish.
            </div>
          )}
          {isTest && o?.result && (
            <div className="card p-5 rise">
              {o.submitted && (
                <div className="mb-3 text-sm text-phosphor flex items-center gap-2">
                  <Check size={14} /> Answer saved. You can change it until you finish.
                </div>
              )}
              <ResultTable r={o.result} title="Your rows" />
            </div>
          )}

          {v.pack.hasSql && (
            <div className={`card p-5 ${showSchema && q.type === "sql" ? "" : "hidden"}`}>
              <div className="label mb-4">Tables</div>
              <SchemaExplorer
                topic={v.pack.id}
                onInsert={insert}
                onTables={(t) => setSchemaMap(Object.fromEntries(t.map((x) => [x.name, x.columns.map((c) => c.name)])))}
              />
            </div>
          )}
        </section>
      )}

      {/* Assistant */}
      {q && (
        <aside className="xl:sticky xl:top-6 h-fit">
          {isTest ? (
            <div className="card p-6 text-center">
              <Lock className="mx-auto mb-3 text-fg-muted" />
              <div className="font-brand text-xl mb-2">Assistant is off</div>
              <p className="text-sm text-fg-dim">This round is just you. {q.type === "sql" ? "Run your query as many times as you like, then submit." : "Pick or type your answer, then submit."} You&apos;ll see your score at the end.</p>
            </div>
          ) : tutor ? (
            <Tutor q={q} base={base} current={q.type === "choice" ? (q.options?.[Number(sql[q.id])] ?? "") : (sql[q.id] ?? "")} reload={reload} />
          ) : (
            <AnswerBot q={q} base={base} reload={reload} />
          )}
        </aside>
      )}

      {pop && (
        <div key={pop.key} className="xp-pop fixed left-1/2 top-24 z-50 -translate-x-1/2 font-brand text-4xl text-tungsten pointer-events-none" onAnimationEnd={() => setPop(null)}>
          +{pop.n} XP
        </div>
      )}
    </div>
  );
}

function Tutor({ q, base, current, reload }: { q: Q; base: string; current: string; reload: () => Promise<View> }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [ask, setAsk] = useState("");
  const [asking, setAsking] = useState(false);
  const u = q.unlock;
  const [left, setLeft] = useState(u?.waitSecs ?? 0);
  useEffect(() => {
    setLeft(u?.waitSecs ?? 0);
    const t = setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000);
    return () => clearInterval(t);
  }, [u?.waitSecs, u?.level, q.id]);

  const timeReady = !!u && u.level <= 3 && q.attempts >= 1 && left === 0;
  const ready = !!u && (u.available || timeReady) && !q.solved;

  const getHint = async () => {
    setBusy(true);
    setMsg("");
    const j = await post(`${base}/hint`, { qid: q.id });
    if (j.error) setMsg(j.error);
    await reload();
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-1">
          <GraduationCap size={16} className="text-ember" />
          <div className="font-brand text-lg">Your coach</div>
        </div>
        <p className="text-xs text-fg-muted mb-5">Hints, not answers. Each rung unlocks as you try.</p>
        <ol className="space-y-2">
          {[1, 2, 3, 4].map((lv) => {
            const seen = q.hintLevel >= lv;
            const isNext = u?.level === lv && !seen;
            return (
              <li key={lv} className={`rounded-xl border px-3 py-2.5 transition-all ${seen ? "border-line bg-surface-2/60" : isNext && ready ? "border-ember/60 bg-crimson/10" : "border-line/60 opacity-70"}`}>
                <div className="flex items-center gap-2 text-sm">
                  {seen ? <Unlock size={13} className="text-ok" /> : <Lock size={13} className="text-fg-muted" />}
                  <span className={seen ? "text-fg" : "text-fg-dim"}>
                    {lv}. {LEVELS[lv]}
                  </span>
                  <span className="ml-auto text-[10px] text-fg-muted">{LEVEL_DESC[lv]}</span>
                </div>
              </li>
            );
          })}
        </ol>
        {!q.solved && u && q.hintLevel < 4 && (
          <div className="mt-4">
            <button className={`btn w-full justify-center ${ready ? "btn-primary" : ""}`} disabled={!ready || busy} onClick={getHint}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : ready ? <Unlock size={15} /> : <Lock size={15} />} {ready ? `Show ${LEVELS[u.level].toLowerCase()}` : LEVELS[u.level]}
            </button>
            {!ready && (
              <p className="mt-2 text-[11px] text-center text-fg-muted">
                {q.attempts === 0
                  ? "Try once first — even a wrong answer helps you remember."
                  : `Unlocks after ${Math.max(0, u.needAttempts - q.attempts)} more tr${u.needAttempts - q.attempts === 1 ? "y" : "ies"}${u.level <= 3 ? ` or in ${left}s` : ""}.`}
              </p>
            )}
            {msg && <p className="mt-2 text-[11px] text-ember text-center">{msg}</p>}
          </div>
        )}
      </div>

      {q.hints.map((h, i) => (
        <div key={i} className="card p-4 rise">
          <div className="label mb-2 flex items-center gap-2">
            {LEVELS[h.level]} {h.source === "guard" && <span className="chip !text-[9px] text-phosphor border-phosphor/30">safe version</span>}
          </div>
          <Markdownish text={h.text} />
        </div>
      ))}

      <div className="card p-4">
        <div className="label mb-2">Ask your coach</div>
        <div className="space-y-2 max-h-64 overflow-auto mb-3">
          {q.chat.map((m, i) => (
            <div key={i} className={`text-sm rounded-xl px-3 py-2 ${m.role === "user" ? "bg-surface-2 ml-6" : "bg-crimson/10 mr-6"}`}>
              <Markdownish text={m.text} />
            </div>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!ask.trim()) return;
            setAsking(true);
            await post(`${base}/chat`, { qid: q.id, message: ask, current });
            setAsk("");
            await reload();
            setAsking(false);
          }}
        >
          <input className="input" placeholder="Ask about the idea, not the answer…" value={ask} onChange={(e) => setAsk(e.target.value)} />
          <button className="btn !px-3" disabled={asking}>
            {asking ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          </button>
        </form>
      </div>
    </div>
  );
}

function AnswerBot({ q, base, reload }: { q: Q; base: string; reload: () => Promise<View> }) {
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [q.chat.length]);
  const send = async (text: string) => {
    if (!text.trim()) return;
    setBusy(true);
    await post(`${base}/chat`, { qid: q.id, message: text });
    setAsk("");
    await reload();
    setBusy(false);
  };
  return (
    <div className="card p-5 flex flex-col max-h-[calc(100vh-8rem)]">
      <div className="flex items-center gap-2 mb-1">
        <Bot size={16} className="text-ember" />
        <div className="font-brand text-lg">AI assistant</div>
      </div>
      <p className="text-xs text-fg-muted mb-4">Ask anything. It can give you the answer.</p>
      <div className="flex-1 overflow-auto space-y-3 mb-4 min-h-24">
        {q.chat.length === 0 && (
          <button className="btn w-full justify-center" onClick={() => send(q.type === "sql" ? "Write the SQL query for this question." : "What's the answer to this question?")}>
            <Sparkles size={14} /> {q.type === "sql" ? "Write this query for me" : "Tell me the answer"}
          </button>
        )}
        {q.chat.map((m, i) => (
          <div key={i} className={`text-sm rounded-xl px-3 py-2 ${m.role === "user" ? "bg-surface-2 ml-6" : "bg-crimson/10 mr-2"}`}>
            <Markdownish text={m.text} />
          </div>
        ))}
        {busy && <Loader2 size={14} className="animate-spin text-fg-muted" />}
        <div ref={endRef} />
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(ask);
        }}
      >
        <input className="input" placeholder="Ask the assistant…" value={ask} onChange={(e) => setAsk(e.target.value)} />
        <button className="btn !px-3" disabled={busy}>
          <Send size={14} />
        </button>
      </form>
    </div>
  );
}

/** Tiny renderer: ```code``` blocks with copy, everything else as text. */
function Markdownish({ text }: { text: string }) {
  const parts = useMemo(() => text.split(/```(?:sql)?\n?([\s\S]*?)```/g), [text]);
  return (
    <div className="space-y-2 leading-relaxed">
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <div key={i} className="relative group">
            <pre className="rounded-lg bg-bg/80 border border-line p-3 text-xs font-mono text-tungsten whitespace-pre-wrap">{p.trim()}</pre>
            <button className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 text-fg-muted hover:text-fg" onClick={() => navigator.clipboard.writeText(p.trim())} title="Copy">
              <Copy size={12} />
            </button>
          </div>
        ) : p.trim() ? (
          <p key={i} className="whitespace-pre-wrap text-fg-dim">
            {p.trim()}
          </p>
        ) : null,
      )}
    </div>
  );
}

function Mood({ base, stage, kind, onDone }: { base: string; stage: string; kind: string; onDone: () => void }) {
  const [a, setA] = useState<Record<string, number>>({});
  const items: [string, string, [string, string]][] = [
    ["enjoy", stage === "mood1" ? "How much did you enjoy the practice?" : "How much did you enjoy the solo round?", ["Not at all", "Loved it"]],
    ["more", "Would you want to do more of this tomorrow?", ["No thanks", "Absolutely"]],
    ["bored", "How bored did you feel?", ["Not bored", "Very bored"]],
    ["confident", "How confident do you feel writing SQL on your own now?", ["Not at all", "Very"]],
  ];
  const faces = ["😣", "😕", "😐", "🙂", "🤩"];
  const ready = items.every(([k]) => a[k]);
  return (
    <div className="mx-auto max-w-2xl py-6 rise">
      <div className="label mb-3">Quick check-in</div>
      <h1 className="font-brand text-4xl tracking-tight mb-2">
        How did that <span className="hl text-ember">feel</span>?
      </h1>
      <p className="text-fg-dim mb-8">{stage === "mood1" && kind === "study" ? "Next up: 6 new questions with the assistant switched off." : "Last step — then your results."}</p>
      <div className="space-y-4">
        {items.map(([k, label, [lo, hi]], i) => (
          <div key={k} className="card p-5 rise" style={{ ["--delay" as string]: `${i * 70}ms` }}>
            <div className="text-sm mb-4">{label}</div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-fg-muted w-16">{lo}</span>
              <div className="flex flex-1 justify-between">
                {faces.map((f, n) => (
                  <button
                    key={n}
                    onClick={() => setA({ ...a, [k]: n + 1 })}
                    className={`h-12 w-12 rounded-full text-2xl transition-all ${a[k] === n + 1 ? "bg-crimson/25 ring-2 ring-ember scale-110" : "bg-surface-2/60 hover:bg-surface-2 hover:scale-105"}`}
                  >
                    {k === "bored" ? faces[4 - n] : f}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-fg-muted w-16 text-right">{hi}</span>
            </div>
          </div>
        ))}
      </div>
      <button
        className="btn btn-primary mt-8"
        disabled={!ready}
        onClick={async () => {
          await post(`${base}/mood`, a);
          onDone();
        }}
      >
        {stage === "mood1" && kind === "study" ? "Start the solo round" : "See my results"} <ChevronRight size={15} />
      </button>
    </div>
  );
}

function Done({ v }: { v: View }) {
  const r = v.results ?? [];
  const practice = v.session.kind === "practice";
  const score = r.filter((x) => (practice ? x.unaided : x.correct)).length;
  return (
    <div className="mx-auto max-w-3xl py-8 text-center rise">
      <div className="mx-auto mb-6 grid h-20 w-20 place-items-center rounded-full bg-crimson/15 burst">
        <PartyPopper className="text-ember" size={34} />
      </div>
      <div className="label mb-3">{practice ? "Solved on your own" : v.session.kind === "retest" ? "Retest score" : "Solo round score"}</div>
      <div className="font-brand text-8xl tracking-tight">
        {score}
        <span className="text-fg-muted text-5xl">/{r.length}</span>
      </div>
      <p className="mt-4 text-fg-dim">
        +{v.session.xp} XP this session · best streak {v.session.best_streak} <Flame size={14} className="inline text-ember" />
      </p>
      <div className="mt-10 grid sm:grid-cols-2 gap-3 text-left">
        {r.map((x) => {
          const good = practice ? x.correct : x.correct;
          return (
            <div key={x.id} className={`card p-4 flex items-center gap-3 ${good ? "!border-ok/30" : ""}`}>
              <span className={`grid h-7 w-7 place-items-center rounded-full ${good ? "bg-ok/15 text-ok" : "bg-crimson/15 text-ember"}`}>{good ? <Check size={14} /> : "×"}</span>
              <span className="text-sm">{x.title}</span>
              <span className="ml-auto text-[10px] text-fg-muted">{practice ? (x.unaided ? "on your own" : x.correct ? "with help" : "skipped") : !x.answered ? "not submitted" : ""}</span>
            </div>
          );
        })}
      </div>
      <a href="/me" className="btn btn-primary mt-10">
        Back to my home <ChevronRight size={15} />
      </a>
      <p className="mt-4 text-xs text-fg-muted">Not signed in? Hand the laptop back to your facilitator.</p>
    </div>
  );
}
