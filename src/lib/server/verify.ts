import "server-only";
import type { Answer, Check, Question, StudyKind } from "@/lib/types";
import type { AiReview } from "./ai-review";

/*
  The verification pipeline ("the four heddles"). Pure functions so they are easy to test.
  The AI check uses a language model's review when one is passed in (see ai-review.ts) and the
  simple effort score otherwise. Either way it only ever flags, never rejects.
*/

export const THRESHOLDS = {
  minTimeRatio: 0.3, // finishing faster than 30% of the estimate is flagged
  trustedAfter: 3, // approved submissions before a worker is "Trusted"
  aiFlagBelow: 50,
};

type Ctx = {
  kind: StudyKind;
  minutes: number;
  durationSec: number;
  reviewMode: "auto" | "manual";
  onFail: "hold" | "reject";
  approvedCount: number;
  /** How many different researchers have reported this worker (reports that still count). */
  reportedBy: number;
  questions?: Question[];
  answers?: Record<string, Answer>;
  code?: string;
  expectedCode?: string;
  proof?: string;
  deliverable?: "text" | "link" | "image";
  /** The model's review of the written content, if it ran. */
  ai?: AiReview | null;
};

export type Verdict = { status: "approved" | "review" | "rejected"; checks: Check[]; reason: string };

const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

function effortScore(texts: string[]): number {
  const all = texts.join(" ");
  const w = words(all);
  if (!w) return 0;
  const unique = new Set(all.toLowerCase().match(/[a-zÀ-￿]+/g) ?? []).size;
  const variety = unique / Math.max(1, w);
  return Math.round(Math.min(96, 30 + w * 2.6) * Math.min(1, 0.55 + variety));
}

export function verify(c: Ctx): Verdict {
  const checks: Check[] = [];
  const minSec = c.minutes * 60 * THRESHOLDS.minTimeRatio;
  const fmt = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.round(s)}s`);

  // 1. Rules
  if (c.kind === "job") {
    const p = (c.proof ?? "").trim();
    const ok = c.deliverable === "link" ? /^https?:\/\/\S+\.\S+/.test(p) : p.length >= 20;
    checks.push({ key: "rules", label: "Rules", status: ok ? "pass" : "fail", detail: ok ? "proof attached" : c.deliverable === "link" ? "not a valid link" : "proof too short" });
  } else {
    const tooFast = c.durationSec < minSec;
    let straight = false;
    if (c.kind === "survey") {
      const scales = (c.questions ?? []).filter((q) => q.type === "scale").map((q) => c.answers?.[q.id]);
      straight = scales.length >= 3 && scales.every((v) => v === scales[0]);
    }
    checks.push({
      key: "rules",
      label: "Rules",
      status: tooFast || straight ? "flag" : "pass",
      detail: tooFast ? `${fmt(c.durationSec)} · faster than expected` : straight ? "same answer everywhere" : fmt(c.durationSec),
    });
  }

  // 2. Gold questions (survey) or completion code (external)
  if (c.kind === "external") {
    const norm = (s?: string) => (s ?? "").replace(/[\s-]/g, "").toUpperCase();
    const ok = !!c.expectedCode && norm(c.code) === norm(c.expectedCode);
    checks.push({ key: "code", label: "Code", status: ok ? "pass" : "fail", detail: ok ? "code matches" : "code doesn't match" });
  } else if (c.kind === "survey") {
    const golds = (c.questions ?? []).filter((q): q is Extract<Question, { type: "single" }> => q.type === "single" && !!q.gold);
    const right = golds.filter((q) => c.answers?.[q.id] === q.gold).length;
    checks.push({
      key: "gold",
      label: "Gold",
      status: right === golds.length ? "pass" : "fail",
      detail: golds.length ? `${right}/${golds.length} correct` : "none in this study",
    });
  } else {
    checks.push({ key: "gold", label: "Brief", status: "pass", detail: "matches task type" });
  }

  // 3. AI review (written content only; flags, never rejects)
  const texts =
    c.kind === "job"
      ? [c.proof ?? ""]
      : c.kind === "survey"
        ? (c.questions ?? []).filter((q) => q.type === "text" || q.type === "short").map((q) => String(c.answers?.[q.id] ?? ""))
        : [];
  // the effort score only reads paragraphs: a one-line answer ("Accra") is meant to be short
  const paragraphs =
    c.kind === "survey" ? (c.questions ?? []).filter((q) => q.type === "text").map((q) => String(c.answers?.[q.id] ?? "")) : texts;
  if (texts.length && c.deliverable !== "link" && c.ai) {
    checks.push({ key: "ai", label: "AI", status: c.ai.verdict, detail: c.ai.reason });
  } else if (paragraphs.length && c.deliverable !== "link") {
    const score = effortScore(paragraphs);
    checks.push({ key: "ai", label: "AI", status: score >= THRESHOLDS.aiFlagBelow ? "pass" : "flag", detail: `effort ${score}` });
  } else {
    checks.push({ key: "ai", label: "AI", status: "pass", detail: "nothing written to read" });
  }

  // 4. Trust: a worker researchers have reported always gets a human look
  const trusted = c.approvedCount >= THRESHOLDS.trustedAfter;
  checks.push(
    c.reportedBy >= 2
      ? { key: "trust", label: "Trust", status: "flag", detail: `reported by ${c.reportedBy} researcher${c.reportedBy > 1 ? "s" : ""}` }
      : { key: "trust", label: "Trust", status: "pass", detail: trusted ? "Trusted worker" : "New worker" },
  );

  // A failed check holds the payment for the researcher to release or reject, unless they chose
  // automatic rejection for this project. Either way the worker sees exactly why.
  const failed = checks.find((x) => x.status === "fail");
  if (failed) {
    const why: Record<string, string> = {
      code: "The completion code doesn't match the one shown at the end of the survey.",
      gold: "An attention-check question was answered incorrectly.",
      rules: "The submitted proof doesn't meet the task's requirements.",
    };
    const base = why[failed.key] ?? "This submission did not pass verification.";
    if (c.onFail === "reject") return { status: "rejected", checks, reason: base };
    return { status: "review", checks, reason: `${base} Your payment is on hold while the researcher takes a look. They can still release it.` };
  }
  if (c.reviewMode === "manual") {
    return { status: "review", checks, reason: "The requester reviews every submission for this project. You'll be paid the moment it's approved." };
  }
  const flagged = checks.filter((x) => x.status === "flag");
  if (flagged.length) {
    return {
      status: "review",
      checks,
      reason: `Held for a quick review: ${flagged.map((f) => f.detail).join(", ")}. If approved, you're paid automatically.`,
    };
  }
  return { status: "approved", checks, reason: "All checks passed." };
}
