import { getSetting, setSetting } from "@/lib/db";
import { backend, pgUrl } from "@/lib/practice";

export const runtime = "nodejs";

const mask = (u: string) => u.replace(/:\/\/([^:]+):[^@]*@/, "://$1:••••••@");

export async function GET() {
  return Response.json({ textModel: getSetting("textModel"), retestDays: getSetting("retestDays"), backend: backend(), practiceDbUrl: pgUrl() ? mask(pgUrl()) : "" });
}
export async function POST(req: Request) {
  const b = await req.json();
  if (b.textModel) setSetting("textModel", String(b.textModel));
  if (b.retestDays !== undefined) setSetting("retestDays", String(Math.max(0, Number(b.retestDays) || 0)));
  return Response.json({ ok: true });
}
