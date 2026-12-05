import { CKB, getPayment, keysend } from "@/lib/fiber/hub";
import { labDisabled } from "@/lib/fiber/lab-guard";

/** Pay a worker node over Fiber and report how long until the payment succeeded. */
export async function POST(req: Request) {
  const off = labDisabled();
  if (off) return off;
  const { pubkey, ckb } = (await req.json()) as { pubkey?: string; ckb?: number };
  if (!pubkey || !/^0[23][0-9a-f]{64}$/i.test(pubkey)) return Response.json({ error: "Invalid pubkey" }, { status: 400 });
  const amount = BigInt(Math.round(Math.min(50, Math.max(0.01, ckb ?? 1)) * 100)) * (CKB / 100n);
  const t0 = performance.now();
  try {
    let p = await keysend(pubkey, amount);
    // poll until the payment settles (never re-send: one payment hash per payout)
    for (let i = 0; i < 100 && p.status !== "Success" && p.status !== "Failed"; i++) {
      await new Promise((r) => setTimeout(r, 100));
      p = await getPayment(p.payment_hash);
    }
    return Response.json({ ...p, ms: Math.round(performance.now() - t0) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
