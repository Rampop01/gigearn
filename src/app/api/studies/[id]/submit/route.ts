import { getPayoutFor, submit } from "@/lib/server/studies";
import { payQueued } from "@/lib/server/payouts";
import { bad, body, uid } from "@/lib/server/http";
import type { Answer } from "@/lib/types";

export async function POST(req: Request, ctx: RouteContext<"/api/studies/[id]/submit">) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const { id } = await ctx.params;
  const b = await body<{ answers?: Record<string, Answer>; code?: string; proof?: string }>(req);
  if (!b) return bad("Invalid JSON");
  const answers =
    b.answers && typeof b.answers === "object"
      ? Object.fromEntries(
          Object.entries(b.answers)
            .slice(0, 60)
            .map(([k, v]) => [k.slice(0, 20), typeof v === "number" ? v : Array.isArray(v) ? v.slice(0, 60).map((x) => String(x).slice(0, 120)) : String(v).slice(0, 4000)]),
        )
      : undefined;
  let submission;
  try {
    submission = await submit(id, me, { answers, code: b.code?.slice(0, 40), proof: b.proof?.slice(0, 6000) });
  } catch (e) {
    return bad((e as Error).message, 409);
  }
  // approved: pay now over Fiber if the worker's wallet is ready, otherwise it stays queued
  if (submission.payout && submission.payout.status !== "succeeded") {
    await payQueued(me).catch((e) => console.error("payout", e));
    submission = { ...submission, payout: await getPayoutFor(submission.id) };
  }
  return Response.json({ submission });
}
