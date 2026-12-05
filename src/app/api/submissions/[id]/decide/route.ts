import { decide } from "@/lib/server/studies";
import { bad, body, uid } from "@/lib/server/http";

export async function POST(req: Request, ctx: RouteContext<"/api/submissions/[id]/decide">) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const { id } = await ctx.params;
  const b = await body<{ approve?: boolean; reason?: string }>(req);
  if (typeof b?.approve !== "boolean") return bad("approve must be true or false");
  try {
    return Response.json({ submission: decide(me, id, b.approve, b.reason?.slice(0, 300)) });
  } catch (e) {
    return bad((e as Error).message, 404);
  }
}
