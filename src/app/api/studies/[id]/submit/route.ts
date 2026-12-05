import { submit } from "@/lib/server/studies";
import { bad, body, uid } from "@/lib/server/http";

export async function POST(req: Request, ctx: RouteContext<"/api/studies/[id]/submit">) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const { id } = await ctx.params;
  const b = await body<{ answers?: Record<string, string | number>; code?: string; proof?: string }>(req);
  if (!b) return bad("Invalid JSON");
  const answers =
    b.answers && typeof b.answers === "object"
      ? Object.fromEntries(
          Object.entries(b.answers)
            .slice(0, 60)
            .map(([k, v]) => [k.slice(0, 20), typeof v === "number" ? v : String(v).slice(0, 4000)]),
        )
      : undefined;
  try {
    return Response.json({
      submission: submit(id, me, { answers, code: b.code?.slice(0, 40), proof: b.proof?.slice(0, 6000) }),
    });
  } catch (e) {
    return bad((e as Error).message, 409);
  }
}
