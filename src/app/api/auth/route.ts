import { connection } from "next/server";
import { adopt, signIn } from "@/lib/server/auth";
import { anonUid, bad, body, session } from "@/lib/server/http";

/** Who is signed in, if anyone. */
export async function GET(req: Request) {
  await connection();
  const s = session(req);
  return Response.json({ account: s ? { address: s.address, uid: s.uid } : null });
}

/** Sign in with a JoyID signature over signInMessage(address, at). */
export async function POST(req: Request) {
  const b = await body<{ address?: string; at?: string; signature?: { signature: string; identity: string; signType: string } }>(req);
  if (!b?.address || !b.at || !b.signature) return bad("address, at and signature required");
  try {
    const s = await signIn(b.address, b.at, b.signature);
    const anon = anonUid(req);
    if (anon) await adopt(anon, s.uid);
    return Response.json({ token: s.token, address: s.address, uid: s.uid });
  } catch (e) {
    return bad((e as Error).message, 401);
  }
}
