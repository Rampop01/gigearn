import { connection } from "next/server";
import { listSubmissions } from "@/lib/server/studies";
import { bad, uid } from "@/lib/server/http";

export async function GET(req: Request, ctx: RouteContext<"/api/studies/[id]/submissions">) {
  await connection();
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const { id } = await ctx.params;
  try {
    return Response.json({ submissions: await listSubmissions(me, id) });
  } catch (e) {
    return bad((e as Error).message, 404);
  }
}
