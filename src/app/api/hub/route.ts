import { connection } from "next/server";
import { hubInfo, hubWsAddress } from "@/lib/fiber/hub";

/** Hub identity for browser nodes: its pubkey and the WebSocket address to dial. */
export async function GET() {
  await connection();
  try {
    const info = await hubInfo();
    return Response.json({ pubkey: info.pubkey, address: hubWsAddress(process.env.HUB_PEER_ID ?? "") });
  } catch {
    return Response.json({ error: "Payout hub is offline" }, { status: 503 });
  }
}
