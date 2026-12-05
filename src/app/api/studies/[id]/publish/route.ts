import { publishStudy } from "@/lib/server/studies";
import { bad, uid } from "@/lib/server/http";

/** DEMO: publishes without a real Fiber funding invoice yet. */
export async function POST(req: Request, ctx: RouteContext<"/api/studies/[id]/publish">) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const { id } = await ctx.params;
  try {
    return Response.json({ study: publishStudy(me, id) });
  } catch (e) {
    return bad((e as Error).message, 404);
  }
}
