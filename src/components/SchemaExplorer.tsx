"use client";
import { useEffect, useState } from "react";
import { KeyRound, Link2 } from "lucide-react";
export type TableInfo = { name: string; blurb: string; columns: { name: string; type: string; ref?: string }[] };

type Sample = { columns: string[]; rows: unknown[][] } | { error: string };

/** Clickable tables + relationships. Click a column to drop it into the editor. */
export function SchemaExplorer({ topic, onInsert, compact, onTables }: { topic: string; onInsert?: (text: string) => void; compact?: boolean; onTables?: (t: TableInfo[]) => void }) {
  const [data, setData] = useState<{ tables: TableInfo[]; samples: Record<string, Sample> } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [hoverRef, setHoverRef] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/schema?topic=${encodeURIComponent(topic)}`)
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        if (d.tables) onTables?.(d.tables);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic]);
  if (!data) return <div className="h-40 rounded-2xl bg-surface animate-pulse" />;
  if (!data.tables?.length) return <p className="text-sm text-fg-muted">This topic has no tables.</p>;

  const sample = open ? data.samples[open] : null;
  return (
    <div>
      <div className={`grid gap-3 ${compact ? "grid-cols-2" : "grid-cols-2 xl:grid-cols-4"}`}>
        {data.tables.map((t) => {
          const linked = hoverRef && (hoverRef.startsWith(t.name + ".") || t.columns.some((c: TableInfo["columns"][number]) => c.ref === hoverRef));
          return (
            <div
              key={t.name}
              className={`rounded-2xl border p-3 transition-all ${open === t.name ? "border-ember bg-crimson/10" : linked ? "border-tungsten/60 bg-surface-2" : "border-line bg-surface/70 hover:border-line-strong"}`}
            >
              <button className="w-full text-left" onClick={() => setOpen(open === t.name ? null : t.name)}>
                <div className="font-mono text-sm text-fg">{t.name}</div>
                <div className="text-[11px] text-fg-muted mb-2">{t.blurb}</div>
              </button>
              <ul className="space-y-0.5">
                {t.columns.map((c: TableInfo["columns"][number]) => (
                  <li key={c.name}>
                    <button
                      onMouseEnter={() => c.ref && setHoverRef(c.ref)}
                      onMouseLeave={() => setHoverRef(null)}
                      onClick={(e) => onInsert?.(e.shiftKey ? `${t.name}.${c.name}` : c.name)}
                      title={onInsert ? "Click: insert column · Shift+click: insert table.column" : undefined}
                      className="group flex w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-xs hover:bg-surface-2"
                    >
                      {c.type.includes("PK") ? <KeyRound size={10} className="text-tungsten" /> : c.ref ? <Link2 size={10} className="text-phosphor" /> : <span className="w-[10px]" />}
                      <span className="font-mono text-fg-dim group-hover:text-fg">{c.name}</span>
                      <span className="ml-auto text-[10px] text-fg-muted">{c.ref ? `→ ${c.ref}` : c.type.replace(" · PK", "")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-fg-muted">
        <Link2 size={10} className="inline text-phosphor" /> arrows show how tables connect. Hover one to light up its partner. Click a table name to peek at rows{onInsert ? "; click a column to insert it (Shift+click adds the table name)" : ""}.
      </p>
      {open && sample && "columns" in sample && (
        <div className="mt-3 overflow-x-auto rounded-xl border border-line rise">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="bg-surface-2/70">
                {sample.columns.map((c) => (
                  <th key={c} className="px-3 py-2 text-left font-normal text-fg-muted">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sample.rows.map((r, i) => (
                <tr key={i} className="border-t border-line">
                  {r.map((v, j) => (
                    <td key={j} className="px-3 py-1.5 text-fg-dim whitespace-nowrap">
                      {String(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-3 py-1.5 text-[10px] text-fg-muted">first 6 rows of {open}</div>
        </div>
      )}
    </div>
  );
}
