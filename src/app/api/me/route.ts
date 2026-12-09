import { currentLearner } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPack, packs } from "@/lib/packs";
import { learnerState, mastery, totals } from "@/lib/progress";

export const runtime = "nodejs";

/** The learner's home: every topic with its progress, plus the selected topic in detail. */
export async function GET(req: Request) {
  const me = await currentLearner();
  if (!me) return Response.json({ error: "Not signed in" }, { status: 401 });
  const all = packs();
  if (!all.length) return Response.json({ error: "No topics found. Add one in content/packs." }, { status: 500 });
  const wanted = new URL(req.url).searchParams.get("topic");
  const lastUsed = (db().prepare("SELECT pack_id FROM sessions WHERE learner_id=? ORDER BY id DESC LIMIT 1").get(me.id) as { pack_id: string } | undefined)?.pack_id;
  const pack = getPack(wanted ?? "") ?? getPack(lastUsed ?? "") ?? all[0];

  const scoreQ = db().prepare(
    `SELECT s.id, s.kind, s.finished_at, SUM(q.solved) correct, COUNT(*) total
     FROM sessions s JOIN session_questions sq ON sq.session_id=s.id AND sq.phase='test'
     LEFT JOIN qstate q ON q.session_id=s.id AND q.question_id=sq.question_id
     WHERE s.learner_id=? AND s.pack_id=? AND s.stage='done' GROUP BY s.id ORDER BY s.id`,
  );
  const topics = all.map((p) => {
    const m = Object.values(mastery(me.id, p)).filter((x): x is number => x !== null);
    const st = learnerState(me.id, p);
    return { id: p.id, title: p.title, subtitle: p.subtitle ?? "", skills: p.skills.length, progress: m.length ? m.reduce((a, b) => a + b, 0) / p.skills.length : 0, started: st.sessions.length > 0 };
  });
  return Response.json({
    name: me.name,
    ...totals(me.id),
    topics,
    topic: {
      id: pack.id,
      title: pack.title,
      description: pack.description ?? "",
      skills: pack.skills.map((s) => ({ id: s.id, label: s.label })),
      state: learnerState(me.id, pack),
      mastery: mastery(me.id, pack),
      scores: scoreQ.all(me.id, pack.id),
    },
  });
}
