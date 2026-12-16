import { advance, elsewhere, registerWallet } from "@/lib/server/wallet";
import { owed, payQueued } from "@/lib/server/payouts";
import { workerPayouts } from "@/lib/server/studies";
import { bad, body, uid } from "@/lib/server/http";

/**
 * Called by the worker's browser every few seconds while GigEarn is open: links its Fiber
 * node to the user, moves wallet setup along, and pays anything that's waiting.
 */
export async function POST(req: Request) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const b = await body<{ pubkey?: string; address?: string }>(req);
  if (!b?.pubkey || !b.address) return bad("pubkey and address required");
  try {
    await registerWallet(me, b.pubkey, b.address);
    await payQueued(me);
    const state = await advance(me, 0);
    return Response.json({ ...state, owed: await owed(me), payouts: await workerPayouts(me), elsewhere: await elsewhere(me).catch(() => 0) });
  } catch (e) {
    return bad((e as Error).message, 502);
  }
}
