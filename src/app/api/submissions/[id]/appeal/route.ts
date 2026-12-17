import { requestReview } from "@/lib/server/studies";
import { bad, body, uid } from "@/lib/server/http";

/** The worker asks the researcher to look again at a held or rejected submission. */
export async function POST(req: Request, ctx: RouteContext<"/api/submissions/[id]/appeal">) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const { id } = await ctx.params;
  const b = await body<{ note?: string }>(req);
  if (typeof b?.note !== "string") return bad("note required");
  try {
    return Response.json({ submission: await requestReview(me, id, b.note) });
  } catch (e) {
    const m = (e as Error).message;
    return bad(m, m === "Not found" ? 404 : 400);
  }
}
