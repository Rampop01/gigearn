import { connection } from "next/server";
import { checkFunding, fundingRequest } from "@/lib/server/funding";
import { bad, body, uid } from "@/lib/server/http";

/** What to pay and where: the project's budget and the GigEarn treasury address. */
export async function GET(req: Request, ctx: RouteContext<"/api/studies/[id]/fund">) {
  await connection();
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const { id } = await ctx.params;
  try {
    return Response.json(await fundingRequest(me, id));
  } catch (e) {
    return bad((e as Error).message, 404);
  }
}

/** The researcher says "I paid, here's the transaction". The server checks it on-chain. */
export async function POST(req: Request, ctx: RouteContext<"/api/studies/[id]/fund">) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const { id } = await ctx.params;
  const b = await body<{ txHash?: string }>(req);
  if (!b?.txHash) return bad("txHash required");
  try {
    return Response.json(await checkFunding(me, id, b.txHash.trim().toLowerCase()));
  } catch (e) {
    return bad((e as Error).message, 400);
  }
}
