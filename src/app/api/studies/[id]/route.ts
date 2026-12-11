import { connection } from "next/server";
import { getStudy, mySubmission, publicStudy, setStudyStatus } from "@/lib/server/studies";
import { bad, body, uid } from "@/lib/server/http";

export async function GET(req: Request, ctx: RouteContext<"/api/studies/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const s = await getStudy(id);
  if (!s) return bad("Project not found", 404);
  const me = uid(req);
  const owner = !!me && me === s.owner;
  return Response.json({
    study: owner ? s : publicStudy(s),
    owner,
    submission: me ? await mySubmission(s.id, me) : null,
  });
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/studies/[id]">) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const { id } = await ctx.params;
  const b = await body<{ status?: string }>(req);
  if (b?.status !== "live" && b?.status !== "closed") return bad("Invalid status");
  try {
    await setStudyStatus(me, id, b.status);
    return Response.json({ ok: true });
  } catch (e) {
    return bad((e as Error).message, 404);
  }
}
