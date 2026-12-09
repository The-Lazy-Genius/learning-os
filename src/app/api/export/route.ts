import { db } from "@/lib/db";
import { learnerRows } from "@/lib/metrics";
import { defaultPackId, getPack } from "@/lib/packs";

export const runtime = "nodejs";

const esc = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const kind = sp.get("kind") ?? "learners";
  const pack = getPack(sp.get("topic") ?? "") ?? getPack(defaultPackId());
  if (!pack) return new Response("No topics", { status: 404 });
  let lines: string[];
  if (kind === "attempts") {
    const rows = db()
      .prepare("SELECT a.*, l.name, l.arm FROM attempts a JOIN sessions s ON s.id=a.session_id JOIN learners l ON l.id=s.learner_id WHERE s.pack_id=? ORDER BY a.id")
      .all(pack.id) as Record<string, unknown>[];
    const head = ["id", "created_at", "name", "arm", "session_id", "question_id", "kind", "ok", "error", "sql"]; // "sql" = the answer given
    lines = [head.join(","), ...rows.map((r) => head.map((h) => esc(r[h])).join(","))];
  } else {
    const head = ["learner", "group", "sessions", "xp", "first_practice_solved", "first_practice_unaided", "all_practice_solved", "all_practice_total", "hints_L1", "hints_L2", "hints_L3", "borrowed_L4", "bot_messages", "guard_blocks", "practice_min", "test_A_correct", "test_min", "retest_B_correct", "enjoy_after_practice", "more_after_practice", "enjoy_after_test", "more_after_test", "bored_after_test", "confident_after_test"];
    lines = [
      head.join(","),
      ...learnerRows(pack).map((r) =>
        [r.name, r.arm === "tutor" ? "coach" : "answerbot", r.sessions, r.xp, r.practiceSolved, r.practiceUnaided, r.practiceTotalSolved, r.practiceTotal, ...r.hintsByLevel, r.botMsgs, r.guardBlocks, r.practiceMin?.toFixed(1), r.testA, r.testMin?.toFixed(1), r.testB, r.m1?.enjoy, r.m1?.more, r.m2?.enjoy, r.m2?.more, r.m2?.bored, r.m2?.confident]
          .map(esc)
          .join(","),
      ),
    ];
  }
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="learning-os-${pack.id}-${kind}-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
