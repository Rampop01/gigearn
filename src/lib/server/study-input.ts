import "server-only";
import type { NewStudy } from "./studies";
import { hasOptions, type Question } from "@/lib/types";
import { CODE_HINT, CODE_OK } from "@/lib/ids";

/*
  The checks a project's content must pass, shared by creating it and editing a draft.
  Throws an Error with a message for the researcher.
*/
export const clean = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");

export function parseStudy(b: Partial<NewStudy>): NewStudy {
  const kind = b.kind;
  if (kind !== "survey" && kind !== "external" && kind !== "job") throw new Error("Choose a project type");
  const title = clean(b.title, 120);
  if (title.length < 4) throw new Error("Give your project a title");
  const reward = Number(b.reward);
  const places = Math.round(Number(b.places));
  const minutes = Math.round(Number(b.minutes));
  if (!(reward >= 1 && reward <= 500)) throw new Error("Reward must be between 1 and 500 CKB");
  if (!(places >= 1 && places <= 5000)) throw new Error("Places must be between 1 and 5000");
  if (!(minutes >= 1 && minutes <= 240)) throw new Error("Estimated time must be 1-240 minutes");

  let questions: Question[] | undefined;
  if (kind === "survey") {
    questions = (Array.isArray(b.questions) ? b.questions : []).slice(0, 40).map((q, i) => {
      const id = `q${i + 1}`;
      const text = clean(q.text, 300);
      if (q.type === "single" || q.type === "multi" || q.type === "dropdown") {
        // options are unique: a duplicate would make two answers look the same
        const options = [...new Set((q.options ?? []).map((o) => clean(o, 120)).filter(Boolean))].slice(0, q.type === "dropdown" ? 60 : 12);
        if (q.type === "single") return { id, type: "single", text, options, gold: q.gold && options.includes(q.gold) ? q.gold : undefined };
        return { id, type: q.type, text, options };
      }
      if (q.type === "scale") return { id, type: "scale", text, min: clean(q.min, 40) || "Low", max: clean(q.max, 40) || "High", points: q.points === 10 ? 10 : 5 };
      if (q.type === "short") return { id, type: "short", text };
      return { id, type: "text", text };
    });
    if (!questions.length || questions.some((q) => !q.text || (hasOptions(q) && q.options.length < 2)))
      throw new Error("Every question needs text, and choice questions need at least 2 options");
  }
  let externalUrl: string | undefined;
  let completionCode: string | undefined;
  if (kind === "external") {
    externalUrl = clean(b.externalUrl, 600);
    if (!/^https:\/\/\S+\.\S+/.test(externalUrl)) throw new Error("Paste the https:// link to your survey");
    completionCode = clean(b.completionCode, 40) || undefined;
    if (completionCode && !CODE_OK.test(completionCode)) throw new Error(CODE_HINT);
  }
  if (kind === "job" && clean(b.brief, 4000).length < 20) throw new Error("Describe the task in a few sentences");

  return {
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
    completionCode,
    brief: kind === "job" ? clean(b.brief, 4000) : undefined,
    deliverable: kind === "job" ? (["text", "link", "image"].includes(b.deliverable ?? "") ? b.deliverable : "text") : undefined,
    criteria: clean(b.criteria, 1000) || undefined,
    reviewMode: kind === "job" ? "manual" : b.reviewMode === "manual" ? "manual" : "auto",
    onFail: b.onFail === "reject" ? "reject" : "hold",
  };
}
