import { connection } from "next/server";
import { getStudy } from "@/lib/server/studies";
import { bad } from "@/lib/server/http";

/*
  For the sample form only: the title and completion code of a project whose survey link is
  GigEarn's own /sample-survey page. A real form shows its code on its last page; this is the
  sample form doing the same. Any other project's code stays private.
*/
export async function GET(req: Request) {
  await connection();
  const id = new URL(req.url).searchParams.get("project")?.toUpperCase() ?? "";
  const s = id ? await getStudy(id) : null;
  if (!s || s.kind !== "external" || !s.completionCode || !/\/sample-survey(\?|$)/.test(s.externalUrl ?? "")) return bad("Not found", 404);
  return Response.json({ title: s.title, code: s.completionCode });
}
