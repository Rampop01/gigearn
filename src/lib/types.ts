// Shared types between the API and the UI.

export type StudyKind = "survey" | "external" | "job";

export type Question =
  | { id: string; type: "single"; text: string; options: string[]; gold?: string }
  | { id: string; type: "scale"; text: string; min: string; max: string }
  | { id: string; type: "text"; text: string; placeholder?: string };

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
  status: "draft" | "live" | "closed";
  funded: boolean;
  createdAt: number;
  // counts
  filled: number;
  approved: number;
};

/** Owner-only fields. */
export type StudyPrivate = Study & { completionCode?: string; owner: string };

export type CheckStatus = "pass" | "flag" | "fail";
export type Check = { key: "rules" | "gold" | "ai" | "trust" | "code" | "review"; label: string; status: CheckStatus; detail: string };

export type Submission = {
  id: string;
  studyId: string;
  worker: string;
  status: "started" | "approved" | "review" | "rejected";
  answers?: Record<string, string | number>;
  code?: string;
  proof?: string;
  checks: Check[];
  reason?: string;
  startedAt: number;
  submittedAt?: number;
  payout?: Payout;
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
  createdAt: number;
};

export const KIND_LABEL: Record<StudyKind, string> = {
  survey: "Survey",
  external: "External survey",
  job: "Task",
};

/** Platform fee on top of rewards. */
export const FEE_RATE = 0.1;
