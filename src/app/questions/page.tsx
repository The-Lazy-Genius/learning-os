import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { SchemaExplorer } from "@/components/SchemaExplorer";
import { answerText, defaultPackId, getPack, packErrors, packs } from "@/lib/packs";
import { backend, expected } from "@/lib/practice";

export const dynamic = "force-dynamic";

const TYPE: Record<string, string> = { sql: "SQL", choice: "multiple choice", text: "short answer" };

export default async function Questions({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  const all = packs();
  const errors = packErrors();
  const pack = getPack(topic ?? "") ?? getPack(defaultPackId());

  const counts: Record<string, string> = {};
  if (pack)
    for (const q of pack.questions.filter((x) => x.type === "sql")) {
      try {
        counts[q.id] = `${(await expected(pack, q)).rows.length} rows`;
      } catch (e) {
        counts[q.id] = `SQL error: ${(e as Error).message}`;
      }
    }

  return (
    <div className="max-w-6xl">
      <header className="mb-8 rise">
        <div className="label mb-2">
          Topics · {all.length} loaded from <code>content/packs</code> · SQL runs on {backend()}
        </div>
        <h1 className="font-brand text-4xl tracking-tight">
          Teach <span className="hl text-ember">anything</span>. Add a folder.
        </h1>
        <p className="mt-3 text-fg-dim text-sm max-w-3xl">
          Each topic is a <code className="font-mono text-tungsten">pack.json</code> with skills and questions (SQL, multiple choice or short answer). Practice picks one question per skill at the learner&apos;s level. Everyone takes the same solo round: form A after the first session, form B days later. See CONTENT.md.
        </p>
      </header>

      {errors.length > 0 && (
        <div className="card p-5 mb-6 !border-crimson/40">
          <div className="flex items-center gap-2 mb-3 text-ember">
            <AlertTriangle size={16} /> Problems in topic packs (fix these in pack.json)
          </div>
          <ul className="space-y-1 text-sm text-fg-dim">
            {errors.map((e, i) => (
              <li key={i}>
                <code className="font-mono text-tungsten">{e.pack}</code> — {e.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="seg mb-6 flex-wrap">
        {all.map((p) => (
          <Link key={p.id} href={`/questions?topic=${p.id}`} className={`px-4 py-2 rounded-full text-sm ${p.id === pack?.id ? "bg-surface-2 text-fg shadow-[inset_0_0_0_1px_var(--line-strong)]" : "text-fg-dim"}`}>
            {p.title}
          </Link>
        ))}
      </div>

      {pack && (
        <>
          <div className="card p-6 mb-6">
            <div className="font-brand text-2xl">{pack.title}</div>
            {pack.description && <p className="text-sm text-fg-dim mt-1">{pack.description}</p>}
            <p className="text-xs text-fg-muted mt-2">
              {pack.skills.length} skills · {pack.questions.length} questions · folder <code className="font-mono">content/packs/{pack.dir.split(/[\\/]/).pop()}</code>
            </p>
          </div>

          {pack.dataset && (
            <div className="card p-6 mb-6">
              <div className="label mb-4">Dataset</div>
              <SchemaExplorer topic={pack.id} />
            </div>
          )}

          <div className="space-y-6">
            {pack.skills.map((s, i) => (
              <section key={s.id} className="card p-6">
                <div className="flex items-baseline gap-3 mb-2">
                  <span className="font-mono text-xs text-ember">{String(i + 1).padStart(2, "0")}</span>
                  <h2 className="font-brand text-2xl">{s.label}</h2>
                </div>
                <p className="text-xs text-fg-muted mb-5">Concept hint: {s.concept}</p>
                <div className="grid md:grid-cols-2 gap-4">
                  {pack.questions
                    .filter((q) => q.skill === s.id)
                    .map((q) => (
                      <div key={q.id} className="rounded-xl border border-line bg-surface/50 p-4">
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                          {q.phase === "practice" ? (
                            <span className="chip text-tungsten border-tungsten/30">practice · L{q.level}</span>
                          ) : (
                            <span className="chip text-phosphor border-phosphor/30">solo test · form {q.form}</span>
                          )}
                          <span className="chip">{TYPE[q.type]}</span>
                          <span className="text-sm">{q.title}</span>
                          {counts[q.id] && <span className="ml-auto text-[11px] font-mono text-fg-muted">{counts[q.id]}</span>}
                        </div>
                        <p className="text-sm text-fg-dim mb-3">{q.prompt}</p>
                        {q.type === "choice" && (
                          <ul className="mb-2 space-y-1 text-xs">
                            {q.options!.map((o, k) => (
                              <li key={k} className={k === q.answer ? "text-ok" : "text-fg-muted"}>
                                {String.fromCharCode(65 + k)}. {o}
                              </li>
                            ))}
                          </ul>
                        )}
                        {q.type !== "choice" && <pre className="rounded-lg bg-bg/70 border border-line p-3 text-[11px] font-mono text-tungsten whitespace-pre-wrap">{answerText(q)}</pre>}
                        {q.nudge && <p className="mt-2 text-[11px] text-fg-muted">Nudge: {q.nudge}</p>}
                      </div>
                    ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
