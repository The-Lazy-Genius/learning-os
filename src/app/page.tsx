import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { metrics } from "@/lib/metrics";
import { defaultPackId, getPack, packs } from "@/lib/packs";

export const dynamic = "force-dynamic";

const f1 = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toFixed(1));
const signed = (n: number | null) => (n === null ? "—" : `${n > 0 ? "+" : ""}${n.toFixed(1)}`);

export default async function Lab({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  const pack = getPack(topic ?? "") ?? getPack(defaultPackId());
  if (!pack)
    return (
      <p className="text-fg-dim">
        No topics found. Add a pack in <code className="font-mono">content/packs</code> (see CONTENT.md).
      </p>
    );
  const m = metrics(pack);
  const N = m.n;
  const q = `topic=${pack.id}`;
  return (
    <div className="max-w-[1300px]">
      <header className="mb-10 flex flex-wrap items-end justify-between gap-6 rise">
        <div>
          <div className="label mb-3">
            Lab results · {pack.title} · {m.totals.learners} learners · {m.totals.studied} took the first solo round · {m.totals.retested} retested
          </div>
          <h1 className="font-brand text-5xl tracking-tight leading-[1.02]">
            Does the skill <span className="hl text-ember">stay</span> when the help leaves?
          </h1>
        </div>
        <div className="flex gap-3">
          <a href={`/api/export?kind=learners&${q}`} className="btn">
            Learners CSV
          </a>
          <a href={`/api/export?kind=attempts&${q}`} className="btn">
            Attempts CSV
          </a>
          <Link href="/learners" className="btn btn-primary">
            Add learner <ArrowUpRight size={15} />
          </Link>
        </div>
      </header>

      {packs().length > 1 && (
        <div className="seg mb-6 flex-wrap">
          {packs().map((p) => (
            <Link key={p.id} href={`/?topic=${p.id}`} className={`px-4 py-2 rounded-full text-sm ${p.id === pack.id ? "bg-surface-2 text-fg shadow-[inset_0_0_0_1px_var(--line-strong)]" : "text-fg-dim"}`}>
              {p.title}
            </Link>
          ))}
        </div>
      )}

      <section className="grid lg:grid-cols-2 gap-4 mb-6">
        <Removal
          title="Removal test · right after practice"
          sub="Form A · assistant off · scored by result set"
          effect={m.effectA}
          tutor={m.tutor.A}
          bot={m.bot.A}
          mt={m.tutor.meanA}
          mb={m.bot.meanA}
          p={m.pA}
          n={N}
        />
        <Removal
          title="Delayed retest · days later"
          sub="Form B · new questions · shows what stuck"
          effect={m.effectB}
          tutor={m.tutor.B}
          bot={m.bot.B}
          mt={m.tutor.meanB}
          mb={m.bot.meanB}
          p={m.pB}
          n={N}
        />
      </section>

      <section className="grid lg:grid-cols-3 gap-4 mb-6">
        <Stat
          label="Today's completion (first session practice)"
          a={`${f1(m.tutor.practiceMean)}/${N}`}
          b={`${f1(m.bot.practiceMean)}/${N}`}
          note={m.completionGap === null ? "Hypothesis: retention up, completion not collapsed." : m.completionGap < -1 ? "Coach costs completion — check hint timing." : "Completion holds — withholding didn't collapse it."}
        />
        <Stat
          label="Solved unaided in practice"
          a={`${f1(m.tutor.practiceUnaided)}/${N}`}
          b={`${f1(m.bot.practiceUnaided)}/${N}`}
          note="Solved with no hints and no assistant messages."
        />
        <Stat
          label="Want more tomorrow (1–5, after solo round)"
          a={f1(m.tutor.moreAfterTest)}
          b={f1(m.bot.moreAfterTest)}
          note={`Practice → solo change: coach ${signed(m.tutor.motivationDrop)} · bot ${signed(m.bot.motivationDrop)} (Wu et al. predicts a drop)`}
        />
      </section>

      <section className="grid lg:grid-cols-3 gap-4 mb-6">
        <div className="card p-6 lg:col-span-2 rise" style={{ ["--delay" as string]: "120ms" }}>
          <div className="label mb-5">Solo accuracy by skill · immediate (A) and delayed (B)</div>
          <div className="space-y-4">
            {pack.skills.map((sk) => (
              <div key={sk.id} className="grid grid-cols-[170px_1fr_1fr] items-center gap-4">
                <span className="text-sm text-fg-dim truncate">{sk.label}</span>
                <div className="space-y-1">
                  <Track v={m.tutor.skillA[sk.id]} hot />
                  <Track v={m.bot.skillA[sk.id]} />
                </div>
                <div className="space-y-1">
                  <Track v={m.tutor.skillB[sk.id]} hot />
                  <Track v={m.bot.skillB[sk.id]} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-[170px_1fr_1fr] gap-4 text-xs text-fg-muted">
            <span className="flex gap-4">
              <span className="flex items-center gap-1.5">
                <i className="h-2 w-2 rounded-full bg-ember" /> Coach
              </span>
              <span className="flex items-center gap-1.5">
                <i className="h-2 w-2 rounded-full bg-fg-muted" /> Bot
              </span>
            </span>
            <span>Form A</span>
            <span>Form B</span>
          </div>
        </div>

        <div className="card p-6 rise" style={{ ["--delay" as string]: "180ms" }}>
          <div className="label mb-5">Hint ladder use (coach group)</div>
          <div className="flex items-end gap-3 h-36">
            {["Nudge", "Concept", "Skeleton", "Answer"].map((l, i) => {
              const max = Math.max(1, ...m.allHints);
              return (
                <div key={l} className="flex-1 h-full flex flex-col items-center gap-2">
                  <span className="font-mono text-xs">{m.allHints[i]}</span>
                  <div className="flex-1 w-full flex items-end">
                    <div className={`w-full rounded-t-lg ${i === 3 ? "bg-crimson" : "bg-gradient-to-t from-crimson/60 to-tungsten/80"}`} style={{ height: `${(m.allHints[i] / max) * 100}%`, minHeight: 4 }} />
                  </div>
                  <span className="text-[10px] text-fg-muted">{l}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-5 flex items-start gap-2 text-xs text-fg-dim">
            <ShieldCheck size={14} className="text-phosphor shrink-0" />
            <span>
              {m.llmHints} model-written hints · <b className="text-fg">{m.guardBlocks}</b> blocked by the guard for giving the answer away
            </span>
          </div>
        </div>
      </section>

      <section className="card overflow-auto rise" style={{ ["--delay" as string]: "240ms" }}>
        <table className="w-full text-sm">
          <thead className="label text-left">
            <tr className="border-b border-line">
              {["Learner", "Group", "Now", "Sessions", "Practice (1st)", "Unaided", "Hints 1·2·3·4", "Bot msgs", "Solo A", "Retest B", "More?", "XP"].map((h) => (
                <th key={h} className="px-4 py-3 font-normal whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.rows.map((r) => (
              <tr key={r.learner_id} className="border-b border-line last:border-0">
                <td className="px-4 py-3">{r.name}</td>
                <td className="px-4 py-3">
                  <span className={`chip ${r.arm === "tutor" ? "text-ember border-ember/40" : "text-fg-dim"}`}>{r.arm === "tutor" ? "Coach" : "Answer-bot"}</span>
                </td>
                <td className="px-4 py-3 text-xs text-fg-muted whitespace-nowrap">{r.stage}</td>
                <td className="px-4 py-3 font-mono">{r.sessions}</td>
                <td className="px-4 py-3 font-mono">{r.practiceSolved}/{N}</td>
                <td className="px-4 py-3 font-mono">{r.practiceUnaided}</td>
                <td className="px-4 py-3 font-mono text-fg-dim">{r.hintsByLevel.join("·")}</td>
                <td className="px-4 py-3 font-mono text-fg-dim">{r.botMsgs}</td>
                <td className="px-4 py-3 font-mono">{r.testA === null ? <span className="text-fg-muted">—</span> : <b>{r.testA}/{N}</b>}</td>
                <td className="px-4 py-3 font-mono">{r.testB === null ? <span className="text-fg-muted">—</span> : <b>{r.testB}/{N}</b>}</td>
                <td className="px-4 py-3 font-mono text-fg-dim">{r.m2?.more ?? "—"}</td>
                <td className="px-4 py-3 font-mono text-fg-dim">{r.xp}</td>
              </tr>
            ))}
            {m.rows.length === 0 && (
              <tr>
                <td colSpan={12} className="px-4 py-10 text-center text-fg-muted">
                  No learners yet.{" "}
                  <Link className="text-ember underline" href="/learners">
                    Add your first learner
                  </Link>
                  .
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Removal({ title, sub, effect, tutor, bot, mt, mb, p, n }: { title: string; sub: string; effect: number | null; tutor: number[]; bot: number[]; mt: number | null; mb: number | null; p: number | null; n: number }) {
  const enough = tutor.length >= 3 && bot.length >= 3;
  return (
    <div className="card p-7 relative overflow-hidden rise">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-crimson/20 blur-3xl" />
      <div className="label mb-1">{title}</div>
      <div className="text-[11px] text-fg-muted mb-5">{sub}</div>
      <div className="flex flex-wrap items-end gap-8">
        <div>
          <div className="font-brand text-6xl tracking-tight">{signed(effect)}</div>
          <div className="text-sm text-fg-dim mt-1">questions (of {n}) · coach − bot</div>
        </div>
        <div className="space-y-1 text-sm">
          <div>
            <span className="text-ember">Coach</span> <span className="font-mono">{f1(mt)}/{n}</span> <span className="text-fg-muted">n={tutor.length}</span>
          </div>
          <div>
            <span className="text-fg-dim">Answer-bot</span> <span className="font-mono">{f1(mb)}/{n}</span> <span className="text-fg-muted">n={bot.length}</span>
          </div>
          <div className="text-xs text-fg-muted pt-1">{p !== null ? `permutation test p = ${p.toFixed(3)}` : "p-value needs 2+ per group"}</div>
        </div>
      </div>
      <DotPlot tutor={tutor} bot={bot} n={n} />
      <p className="mt-3 text-xs text-fg-muted">{enough ? "Report this number as it is, including if it's zero or negative." : "Brief asks for 6+ learners. Until then, read this as direction, not proof."}</p>
    </div>
  );
}

function Stat({ label, a, b, note }: { label: string; a: string; b: string; note: string }) {
  return (
    <div className="card p-6 rise" style={{ ["--delay" as string]: "60ms" }}>
      <div className="label mb-4">{label}</div>
      <div className="flex items-end gap-8">
        <div>
          <div className="font-brand text-4xl text-ember">{a}</div>
          <div className="text-[11px] text-fg-muted">Coach</div>
        </div>
        <div>
          <div className="font-brand text-4xl text-fg-dim">{b}</div>
          <div className="text-[11px] text-fg-muted">Answer-bot</div>
        </div>
      </div>
      <p className="mt-3 text-xs text-fg-muted">{note}</p>
    </div>
  );
}

function Track({ v, hot }: { v: number | null; hot?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 rounded-full bg-surface-2 overflow-hidden">
        <div className={`h-full rounded-full ${hot ? "bg-gradient-to-r from-crimson to-ember" : "bg-fg-muted/60"}`} style={{ width: `${(v ?? 0) * 100}%` }} />
      </div>
      <span className="w-9 text-right font-mono text-[11px] text-fg-muted">{v === null ? "—" : `${Math.round(v * 100)}%`}</span>
    </div>
  );
}

/** Every learner as a dot, so a tiny sample can't hide behind an average. */
function DotPlot({ tutor, bot, n }: { tutor: number[]; bot: number[]; n: number }) {
  const W = 520;
  const row = (y: number, vals: number[], color: string, label: string) => (
    <g>
      <text x={0} y={y + 4} fontSize="11" fill="var(--fg-muted)" fontFamily="var(--font-mono)">
        {label}
      </text>
      <line x1={80} x2={W - 10} y1={y} y2={y} stroke="var(--line)" />
      {vals.map((v, i) => {
        const same = vals.slice(0, i).filter((x) => x === v).length;
        return <circle key={i} cx={80 + (v / Math.max(1, n)) * (W - 90)} cy={y - same * 9} r="5" fill={color} opacity="0.9" />;
      })}
    </g>
  );
  return (
    <svg viewBox={`0 0 ${W} 125`} className="mt-5 w-full">
      {row(45, tutor, "var(--ember)", "coach")}
      {row(100, bot, "var(--fg-muted)", "bot")}
      {Array.from({ length: n + 1 }, (_, k) => (
        <text key={k} x={80 + (k / Math.max(1, n)) * (W - 90)} y={122} fontSize="10" textAnchor="middle" fill="var(--fg-muted)" fontFamily="var(--font-mono)">
          {k}
        </text>
      ))}
    </svg>
  );
}
