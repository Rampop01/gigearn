import { connection } from "next/server";
import { createStudy, listLive, type NewStudy } from "@/lib/server/studies";
import { bad, body, uid } from "@/lib/server/http";
import { parseStudy } from "@/lib/server/study-input";

export async function GET() {
  await connection();
  return Response.json({ studies: await listLive() });
}

export async function POST(req: Request) {
  const owner = uid(req);
  if (!owner) return bad("Missing user", 401);
  const b = await body<Partial<NewStudy>>(req);
  if (!b) return bad("Invalid JSON");
  let input: NewStudy;
  try {
    input = parseStudy(b);
  } catch (e) {
    return bad((e as Error).message);
  }
  const s = await createStudy(owner, input);
  return Response.json({ study: s });
}
