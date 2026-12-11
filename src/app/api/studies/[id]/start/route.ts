import { startSubmission } from "@/lib/server/studies";
import { bad, uid } from "@/lib/server/http";

export async function POST(req: Request, ctx: RouteContext<"/api/studies/[id]/start">) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const { id } = await ctx.params;
  try {
    return Response.json({ submission: await startSubmission(id, me) });
  } catch (e) {
    return bad((e as Error).message, 409);
  }
}
