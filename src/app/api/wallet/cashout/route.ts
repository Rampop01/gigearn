import { connection } from "next/server";
import { cashouts, recordCashout, type CashoutStatus } from "@/lib/server/cashout";
import { bad, body, uid } from "@/lib/server/http";

/** The worker's cash-outs. */
export async function GET(req: Request) {
  await connection();
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  return Response.json({ cashouts: await cashouts(me) });
}

/** The worker's browser reports each step of a cash-out (see src/lib/server/cashout.ts). */
export async function POST(req: Request) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const b = await body<{ id?: string; channelId?: string; to?: string; amount?: number; status?: CashoutStatus; closeTx?: string; sendTx?: string; error?: string }>(req);
  if (!b) return bad("Invalid body");
  if (b.status && !["closing", "sending", "sent", "failed"].includes(b.status)) return bad("Invalid status");
  try {
    return Response.json({ cashout: await recordCashout(me, { ...b, error: b.error?.slice(0, 300) }) });
  } catch (e) {
    return bad((e as Error).message);
  }
}
