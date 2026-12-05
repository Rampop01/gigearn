import { grantStarter, treasuryStatus } from "@/lib/fiber/treasury";
import { labDisabled } from "@/lib/fiber/lab-guard";
import { connection } from "next/server";

export async function GET() {
  await connection();
  const off = labDisabled();
  if (off) return off;
  try {
    return Response.json(await treasuryStatus());
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}

/** Starter CKB for a new worker node: covers its refundable channel reserve plus fees. */
export async function POST(req: Request) {
  const off = labDisabled();
  if (off) return off;
  const { address } = (await req.json()) as { address?: string };
  if (!address) return Response.json({ error: "address required" }, { status: 400 });
  try {
    const r = await grantStarter(address);
    return Response.json(r ? { txHash: r.txHash, amount: Number(r.amount) } : { txHash: null, note: "already has enough" });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
