import { connection } from "next/server";
import { markAllRead, notifications } from "@/lib/server/notify";
import { bad, uid } from "@/lib/server/http";

/** This user's latest notifications and how many are unread. */
export async function GET(req: Request) {
  await connection();
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  return Response.json(await notifications(me));
}

/** Mark them all read (the bell was opened). */
export async function POST(req: Request) {
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  await markAllRead(me);
  return Response.json({ ok: true });
}
