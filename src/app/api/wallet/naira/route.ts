import { connection } from "next/server";
import { joinNaira, nairaStatus } from "@/lib/server/naira";
import { bad, body, uid } from "@/lib/server/http";

/** Naira cash-out (coming soon): today's estimate, and whether this worker is on the waitlist. */
export async function GET(req: Request) {
  await connection();
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  return Response.json(await nairaStatus(me));
}

/** Join the waitlist for naira cash-out, with the worker's bank (name only). */
export async function POST(req: Request) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  const b = await body<{ bank?: string; earnedCkb?: number }>(req);
  return Response.json(await joinNaira(me, b?.bank, b?.earnedCkb));
}
