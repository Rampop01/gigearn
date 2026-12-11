import { connection } from "next/server";
import { listOwned } from "@/lib/server/studies";
import { bad, uid } from "@/lib/server/http";

/** Projects the current user created (researcher dashboard). */
export async function GET(req: Request) {
  await connection();
  const me = uid(req);
  if (!me) return bad("Missing user", 401);
  return Response.json({ studies: await listOwned(me) });
}
