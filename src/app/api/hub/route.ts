import { connection } from "next/server";
import { hubInfo, hubWsAddress, listChannels } from "@/lib/fiber/hub";
import { labDisabled } from "@/lib/fiber/lab-guard";

/** Hub identity for browser nodes: pubkey + WebSocket address to dial. */
export async function GET(req: Request) {
  await connection();
  const off = labDisabled();
  if (off) return off;
  const info = await hubInfo();
  const peerId = process.env.HUB_PEER_ID ?? "";
  const worker = new URL(req.url).searchParams.get("worker");
  const channels = worker ? await listChannels(worker) : [];
  return Response.json({ pubkey: info.pubkey, address: hubWsAddress(peerId), channels });
}
