// Shared types between the API and the UI.

export type StudyKind = "survey" | "external" | "job";

/*
  Survey question types, as in Google Forms:
    single   - multiple choice, pick one (an attention check is a single with a correct answer, gold)
    multi    - checkboxes, pick one or more
    dropdown - pick one from a list
    short    - a one-line answer
    text     - a paragraph
    scale    - a number from 1 to points (5 or 10)
*/
export type Question =
  | { id: string; type: "single"; text: string; options: string[]; gold?: string }
  | { id: string; type: "multi"; text: string; options: string[] }
  | { id: string; type: "dropdown"; text: string; options: string[] }
  | { id: string; type: "scale"; text: string; min: string; max: string; points?: 5 | 10 }
  | { id: string; type: "short"; text: string; placeholder?: string }
  | { id: string; type: "text"; text: string; placeholder?: string };

/** One answer: an option or text, a list of options (checkboxes), or a number (scale). */
export type Answer = string | number | string[];

/** Question types the worker answers by picking from options. */
export const hasOptions = (q: Question): q is Extract<Question, { options: string[] }> => q.type === "single" || q.type === "multi" || q.type === "dropdown";

/** An answer as text, for tables and exports. */
export const answerText = (v: Answer | undefined) => (Array.isArray(v) ? v.join("; ") : v === undefined ? "" : String(v));

export type Study = {
  id: string; // GE-XXXXX
  kind: StudyKind;
  title: string;
  org: string;
  summary: string;
  tag: string;
  dye: string;
  reward: number;
  places: number;
  minutes: number;
  questions?: Question[];
  externalUrl?: string;
  brief?: string;
  deliverable?: "text" | "link" | "image";
  criteria?: string;
  reviewMode: "auto" | "manual";
  /** A submission that fails a check: held for the researcher (default) or rejected automatically. */
  onFail: "hold" | "reject";
  status: "draft" | "live" | "closed";
  funded: boolean;
  createdAt: number;
  /** % of decided submissions this researcher approves, once they've decided enough to say. */
  approvalRate?: number;
  // counts
  filled: number;
  approved: number;
};

/** Owner-only fields. */
export type Refund = { ckb: number; tx?: string; note?: string; at?: number };
export type StudyPrivate = Study & { completionCode?: string; owner: string; fundTx?: string; fundFrom?: string; fundCkb?: number; refund?: Refund };

export type CheckStatus = "pass" | "flag" | "fail";
export type Check = { key: "rules" | "gold" | "ai" | "trust" | "code" | "review"; label: string; status: CheckStatus; detail: string };

export type Submission = {
  id: string;
  studyId: string;
  worker: string;
  status: "started" | "approved" | "review" | "rejected";
  answers?: Record<string, Answer>;
  code?: string;
  proof?: string;
  checks: Check[];
  reason?: string;
  startedAt: number;
  submittedAt?: number;
  payout?: Payout;
  /** The worker asked the researcher to look again. doneAt is set once the researcher decided. */
  appeal?: { note: string; at: number; reply?: string; doneAt?: number };
  /** Set when the researcher reported this worker over this submission (owner view only). */
  report?: { reason: ReportReason; note?: string };
};

export type ReportReason = "bot" | "copied" | "fake" | "abuse" | "other";
export const REPORT_REASONS: Record<ReportReason, string> = {
  bot: "Looks automated or random",
  copied: "Copied or duplicate answers",
  fake: "Fake proof or code",
  abuse: "Abusive or offensive",
  other: "Something else",
};

export type Payout = {
  id: string;
  submissionId: string;
  studyId: string;
  studyTitle?: string;
  dye?: string;
  amount: number;
  status: "queued" | "sent" | "succeeded" | "failed";
  paymentHash?: string;
  seconds?: number;
  simulated: boolean;
  /** Why the last attempt to pay didn't go through (it will be retried). */
  error?: string;
  createdAt: number;
};

export const KIND_LABEL: Record<StudyKind, string> = {
  survey: "Survey",
  external: "External survey",
  job: "Task",
};

/** Platform fee on top of rewards. */
export const FEE_RATE = 0.1;

/** What a researcher pays to publish: every place's reward, plus the platform fee. Rounded to 0.01 CKB. */
export function budgetOf(reward: number, places: number) {
  const subtotal = Math.round(reward * places * 100) / 100;
  const fee = Math.round(subtotal * FEE_RATE * 100) / 100;
  return { subtotal, fee, total: Math.round((subtotal + fee) * 100) / 100 };
}

/** A CKB cell can't hold less than this, so a single on-chain payment must be at least this big. */
export const MIN_FUNDING_CKB = 62;
