import { openOneWayChannel } from "@/lib/fiber/hub";
import { labDisabled } from "@/lib/fiber/lab-guard";

/** Ask the hub to open a one-way payout channel to a worker node. */
export async function POST(req: Request) {
  const off = labDisabled();
  if (off) return off;
  const { pubkey } = (await req.json()) as { pubkey?: string };
  if (!pubkey || !/^0[23][0-9a-f]{64}$/i.test(pubkey)) return Response.json({ error: "Invalid pubkey" }, { status: 400 });
  try {
    // 100 CKB hub reserve + 200 CKB payout float
    const r = await openOneWayChannel(pubkey, 300n);
    return Response.json(r);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
