import { reportWorker } from "@/lib/server/studies";
import { bad, body, uid } from "@/lib/server/http";
import type { ReportReason } from "@/lib/types";

/** A researcher reports the worker behind one of their submissions. */
export async function POST(req: Request, ctx: RouteContext<"/api/submissions/[id]/report">) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const { id } = await ctx.params;
  const b = await body<{ reason?: ReportReason; note?: string }>(req);
  if (!b?.reason) return bad("Pick a reason");
  try {
    return Response.json({ submission: await reportWorker(me, id, b.reason, b.note?.slice(0, 300)) });
  } catch (e) {
    return bad((e as Error).message, 404);
  }
}
