import { connection } from "next/server";
import { createStudy, listLive, type NewStudy } from "@/lib/server/studies";
import { bad, body, uid } from "@/lib/server/http";
import type { Question } from "@/lib/types";

export async function GET() {
  await connection();
  return Response.json({ studies: await listLive() });
}

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");

export async function POST(req: Request) {
  const owner = uid(req);
  if (!owner) return bad("Missing user", 401);
  const b = await body<Partial<NewStudy>>(req);
  if (!b) return bad("Invalid JSON");
  const kind = b.kind;
  if (kind !== "survey" && kind !== "external" && kind !== "job") return bad("Choose a project type");
  const title = clean(b.title, 120);
  if (title.length < 4) return bad("Give your project a title");
  const reward = Number(b.reward);
  const places = Math.round(Number(b.places));
  const minutes = Math.round(Number(b.minutes));
  if (!(reward >= 1 && reward <= 500)) return bad("Reward must be between 1 and 500 CKB");
  if (!(places >= 1 && places <= 5000)) return bad("Places must be between 1 and 5000");
  if (!(minutes >= 1 && minutes <= 240)) return bad("Estimated time must be 1-240 minutes");

  let questions: Question[] | undefined;
  if (kind === "survey") {
    questions = (Array.isArray(b.questions) ? b.questions : []).slice(0, 40).map((q, i) => {
      const id = `q${i + 1}`;
      const text = clean(q.text, 300);
      if (q.type === "single") {
        const options = (q.options ?? []).map((o) => clean(o, 120)).filter(Boolean).slice(0, 10);
        return { id, type: "single", text, options, gold: q.gold && options.includes(q.gold) ? q.gold : undefined };
      }
      if (q.type === "scale") return { id, type: "scale", text, min: clean(q.min, 40) || "Low", max: clean(q.max, 40) || "High" };
      return { id, type: "text", text };
    });
    if (!questions.length || questions.some((q) => !q.text || (q.type === "single" && q.options.length < 2)))
      return bad("Every question needs text, and choice questions need at least 2 options");
  }
  let externalUrl: string | undefined;
  if (kind === "external") {
    externalUrl = clean(b.externalUrl, 600);
    if (!/^https:\/\/\S+\.\S+/.test(externalUrl)) return bad("Paste the https:// link to your survey");
  }
  if (kind === "job" && clean(b.brief, 4000).length < 20) return bad("Describe the task in a few sentences");

  const s = await createStudy(owner, {
    kind,
    title,
    org: clean(b.org, 80) || "Independent researcher",
    summary: clean(b.summary, 300),
    tag: clean(b.tag, 40),
    reward,
    places,
    minutes,
    questions,
    externalUrl,
    brief: kind === "job" ? clean(b.brief, 4000) : undefined,
    deliverable: kind === "job" ? (["text", "link", "image"].includes(b.deliverable ?? "") ? b.deliverable : "text") : undefined,
    criteria: clean(b.criteria, 1000) || undefined,
    reviewMode: kind === "job" ? "manual" : b.reviewMode === "manual" ? "manual" : "auto",
    onFail: b.onFail === "reject" ? "reject" : "hold",
  });
  return Response.json({ study: s });
}
