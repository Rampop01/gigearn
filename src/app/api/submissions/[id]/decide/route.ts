import { decide, forResearcher, getPayoutFor } from "@/lib/server/studies";
import { payQueued } from "@/lib/server/payouts";
import { bad, body, uid } from "@/lib/server/http";

export async function POST(req: Request, ctx: RouteContext<"/api/submissions/[id]/decide">) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const { id } = await ctx.params;
  const b = await body<{ approve?: boolean; reason?: string }>(req);
  if (typeof b?.approve !== "boolean") return bad("approve must be true or false");
  let submission;
  try {
    submission = await decide(me, id, b.approve, b.reason?.slice(0, 300));
  } catch (e) {
    const m = (e as Error).message;
    return bad(m, m === "Not found" ? 404 : 400);
  }
  // approving pays the worker now if their wallet is online; otherwise when they next open GigEarn
  if (submission.payout && submission.payout.status !== "succeeded") {
    await payQueued(submission.worker).catch((e) => console.error("payout", e));
    submission = { ...submission, payout: await getPayoutFor(submission.id) };
  }
  return Response.json({ submission: forResearcher(submission) });
}
