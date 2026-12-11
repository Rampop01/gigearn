import { connection } from "next/server";
import { workerPayouts, workerSubmissions } from "@/lib/server/studies";
import { bad, uid } from "@/lib/server/http";

/** The worker's earnings and submission history. */
export async function GET(req: Request) {
  await connection();
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  return Response.json({ payouts: await workerPayouts(me), submissions: await workerSubmissions(me) });
}
