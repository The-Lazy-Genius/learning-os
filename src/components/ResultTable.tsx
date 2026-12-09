"use client";

export type Result = { columns: string[]; rows: unknown[][] };

const cell = (v: unknown) => (v === null || v === undefined ? "NULL" : typeof v === "number" && !Number.isInteger(v) ? v.toFixed(2) : String(v));

/** One result grid. `marks` colours each row: match / extra / missing. */
export function ResultTable({ r, marks, title, max = 60 }: { r: Result; marks?: ("match" | "extra" | "missing")[]; title?: string; max?: number }) {
  return (
    <div className="min-w-0">
      {title && <div className="label mb-2">{title}</div>}
      <div className="overflow-auto max-h-80 rounded-xl border border-line">
        <table className="w-full text-xs font-mono">
          <thead className="sticky top-0">
            <tr className="bg-surface-2">
              {r.columns.map((c, i) => (
                <th key={i} className="px-3 py-2 text-left font-normal text-fg-muted whitespace-nowrap">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {r.rows.slice(0, max).map((row, i) => {
              const m = marks?.[i];
              return (
                <tr
                  key={i}
                  className={`border-t border-line ${m === "match" ? "bg-ok/10" : m === "extra" ? "bg-crimson/15" : m === "missing" ? "bg-tungsten/15" : ""}`}
                >
                  {row.map((v, j) => (
                    <td key={j} className={`px-3 py-1.5 whitespace-nowrap ${m === "extra" ? "text-ember" : m === "missing" ? "text-tungsten" : "text-fg-dim"}`}>
                      {cell(v)}
                    </td>
                  ))}
                </tr>
              );
            })}
            {r.rows.length === 0 && (
              <tr>
                <td className="px-3 py-3 text-fg-muted" colSpan={Math.max(1, r.columns.length)}>
                  0 rows
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-1 text-[10px] text-fg-muted font-mono">
        {r.rows.length} row{r.rows.length === 1 ? "" : "s"}
        {r.rows.length > max ? ` · showing ${max}` : ""}
      </div>
    </div>
  );
}

/** Your rows vs expected rows, matched by value. */
export function ResultDiff({ got, exp, gotKeys, expKeys }: { got: Result; exp: Result; gotKeys: string[]; expKeys: string[] }) {
  const pool = new Map<string, number>();
  for (const k of expKeys) pool.set(k, (pool.get(k) ?? 0) + 1);
  const gotMarks = gotKeys.map((k) => {
    const n = pool.get(k) ?? 0;
    if (n > 0) {
      pool.set(k, n - 1);
      return "match" as const;
    }
    return "extra" as const;
  });
  const pool2 = new Map<string, number>();
  for (const k of gotKeys) pool2.set(k, (pool2.get(k) ?? 0) + 1);
  const expMarks = expKeys.map((k) => {
    const n = pool2.get(k) ?? 0;
    if (n > 0) {
      pool2.set(k, n - 1);
      return "match" as const;
    }
    return "missing" as const;
  });
  return (
    <div>
      <div className="grid md:grid-cols-2 gap-4">
        <ResultTable r={got} marks={gotMarks} title="Your rows" />
        <ResultTable r={exp} marks={expMarks} title="Expected rows" />
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-fg-muted">
        <span className="flex items-center gap-1.5">
          <i className="h-2 w-2 rounded-sm bg-ok/60" /> match
        </span>
        <span className="flex items-center gap-1.5">
          <i className="h-2 w-2 rounded-sm bg-crimson/60" /> extra (shouldn&apos;t be there)
        </span>
        <span className="flex items-center gap-1.5">
          <i className="h-2 w-2 rounded-sm bg-tungsten/60" /> missing
        </span>
      </div>
    </div>
  );
}
