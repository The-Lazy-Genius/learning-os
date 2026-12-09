"use client";
import { useCallback, useEffect, useState } from "react";
import { UserPlus, ExternalLink, Trash2, Shuffle, GraduationCap, Bot, Loader2, LogIn } from "lucide-react";

type Row = {
  id: number;
  name: string;
  arm: "tutor" | "answerbot";
  note: string | null;
  sessions: number;
  xp: number;
  current: string | null;
  next: { kind: string | null; label: string; sessionId?: number; unlocksAt?: string };
  scoreA: number | null;
  scoreB: number | null;
};

export default function Learners() {
  const [rows, setRows] = useState<Row[]>([]);
  const [topics, setTopics] = useState<{ id: string; title: string }[]>([]);
  const [topic, setTopic] = useState<{ id: string; title: string; n: number } | null>(null);
  const [topicId, setTopicId] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [arm, setArm] = useState<"auto" | "tutor" | "answerbot">("auto");
  const [made, setMade] = useState<{ id: number; arm: string; name: string } | null>(null);
  const [opening, setOpening] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    fetch(`/api/learners${topicId ? `?topic=${topicId}` : ""}`)
      .then((r) => r.json())
      .then((j) => {
        setRows(j.learners);
        setTopics(j.topics);
        setTopic(j.topic);
      });
  }, [topicId]);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  async function openNext(id: number) {
    setOpening(id);
    setErr("");
    const j = await (await fetch("/api/learners/start", { method: "POST", body: JSON.stringify({ learnerId: id, topic: topic?.id }) })).json();
    setOpening(null);
    if (j.error) return setErr(j.error);
    window.open(`/learn/${j.sessionId}`, "_blank");
    load();
  }

  const t = rows.filter((r) => r.arm === "tutor").length;
  const b = rows.filter((r) => r.arm === "answerbot").length;

  return (
    <div className="max-w-6xl">
      <header className="mb-8 rise">
        <div className="label mb-2">Learners</div>
        <h1 className="font-brand text-4xl tracking-tight">
          Add a learner. <span className="hl text-ember">Hand over</span> the laptop.
        </h1>
        <p className="mt-3 text-fg-dim text-sm max-w-2xl">
          Each learner is randomly assigned to the coach (hints) or the answer-bot (plain assistant), keeping the groups balanced. Learners can also just type their name at{" "}
          <a href="/login" className="text-ember underline">
            /login
          </a>{" "}
          and come back on later days with the same name.
        </p>
      </header>

      <section className="grid lg:grid-cols-[1fr_320px] gap-4 mb-8">
        <form
          className="card p-6"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const r = await fetch("/api/learners", { method: "POST", body: JSON.stringify({ name, note, arm: arm === "auto" ? undefined : arm }) });
            const j = await r.json();
            setMade(j);
            setName("");
            setNote("");
            load();
          }}
        >
          <div className="grid md:grid-cols-[1fr_1fr_auto] gap-3 items-end">
            <label>
              <span className="label block mb-1.5">First name</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Riya" />
            </label>
            <label>
              <span className="label block mb-1.5">Note (optional)</span>
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="intern, marketing" />
            </label>
            <button className="btn btn-primary">
              <UserPlus size={15} /> Add
            </button>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <span className="label">Group</span>
            <div className="seg">
              <button type="button" data-on={arm === "auto"} onClick={() => setArm("auto")}>
                <span className="inline-flex items-center gap-1.5">
                  <Shuffle size={13} /> Random (balanced)
                </span>
              </button>
              <button type="button" data-on={arm === "tutor"} onClick={() => setArm("tutor")}>
                Coach
              </button>
              <button type="button" data-on={arm === "answerbot"} onClick={() => setArm("answerbot")}>
                Answer-bot
              </button>
            </div>
          </div>
          {made && (
            <div className="mt-5 rounded-xl border border-ember/40 bg-crimson/10 p-4 flex flex-wrap items-center gap-4 rise">
              <span className="text-sm">
                <b>{made.name}</b> → {made.arm === "tutor" ? "Coach" : "Answer-bot"}
              </span>
              <button type="button" className="btn btn-primary ml-auto" onClick={() => openNext(made.id)}>
                Start their first session <ExternalLink size={14} />
              </button>
            </div>
          )}
        </form>

        <div className="card p-6">
          <div className="label mb-4">Balance</div>
          <div className="space-y-4">
            <Bar icon={<GraduationCap size={14} className="text-ember" />} label="Coach (hints)" n={t} total={Math.max(t, b, 3)} />
            <Bar icon={<Bot size={14} className="text-fg-dim" />} label="Answer-bot" n={b} total={Math.max(t, b, 3)} />
          </div>
          <p className="mt-4 text-xs text-fg-muted">Brief: at least 6 learners, none on your team. Aim for 3+ per group.</p>
        </div>
      </section>

      {topics.length > 1 && (
        <div className="mb-4 flex items-center gap-3">
          <span className="label">Topic</span>
          <div className="seg flex-wrap">
            {topics.map((t) => (
              <button key={t.id} data-on={topic?.id === t.id} onClick={() => setTopicId(t.id)}>
                {t.title}
              </button>
            ))}
          </div>
        </div>
      )}
      {err && <p className="mb-4 text-sm text-ember">{err}</p>}

      <div className="card overflow-auto">
        <table className="w-full text-sm">
          <thead className="label text-left">
            <tr className="border-b border-line">
              {["Learner", "Group", "Now / next", "Solo A", "Retest B", "XP", ""].map((h) => (
                <th key={h} className="px-4 py-3 font-normal whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0 hover:bg-surface-2/40">
                <td className="px-4 py-3">
                  {r.name}
                  {r.note && <span className="ml-2 text-xs text-fg-muted">{r.note}</span>}
                </td>
                <td className="px-4 py-3">
                  <span className={`chip ${r.arm === "tutor" ? "text-ember border-ember/40" : "text-fg-dim"}`}>{r.arm === "tutor" ? "Coach" : "Answer-bot"}</span>
                </td>
                <td className="px-4 py-3 text-xs text-fg-dim">
                  {r.current ?? r.next.label}
                  {r.next.unlocksAt && <span className="block text-fg-muted">retest unlocks {new Date(r.next.unlocksAt).toLocaleString()}</span>}
                </td>
                <td className="px-4 py-3 font-mono">{r.scoreA === null ? "—" : `${r.scoreA}/${topic?.n ?? 0}`}</td>
                <td className="px-4 py-3 font-mono">{r.scoreB === null ? "—" : `${r.scoreB}/${topic?.n ?? 0}`}</td>
                <td className="px-4 py-3 font-mono text-fg-dim">{r.xp}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button className="btn !py-1.5 !px-3 !text-xs" disabled={opening === r.id} onClick={() => openNext(r.id)} title={r.next.label}>
                    {opening === r.id ? <Loader2 size={12} className="animate-spin" /> : <LogIn size={12} />} {r.next.sessionId ? "Resume" : "Open next"}
                  </button>
                  <button
                    className="ml-2 text-fg-muted hover:text-ember align-middle"
                    title="Delete learner and all their data"
                    onClick={async () => {
                      if (!confirm(`Delete ${r.name} and all their data? This can't be undone.`)) return;
                      await fetch(`/api/learners?id=${r.id}`, { method: "DELETE" });
                      load();
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-fg-muted">
                  No learners yet. Add the first one above, or let them sign up at /login.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Bar({ icon, label, n, total }: { icon: React.ReactNode; label: string; n: number; total: number }) {
  return (
    <div>
      <div className="flex items-center gap-2 text-sm mb-1.5">
        {icon} {label} <span className="ml-auto font-mono">{n}</span>
      </div>
      <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
        <div className="h-full rounded-full bg-gradient-to-r from-crimson to-tungsten" style={{ width: `${(n / total) * 100}%` }} />
      </div>
    </div>
  );
}
