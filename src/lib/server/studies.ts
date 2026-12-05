import "server-only";
import { db, newCompletionCode, newId, newStudyId } from "./db";
import { verify } from "./verify";
import type { Check, Payout, Question, Study, StudyKind, StudyPrivate, Submission } from "@/lib/types";

type Row = Record<string, unknown>;

const DYES = ["#f5b700", "#22a565", "#e0492f", "#f4ead5"]; // the footer stripe's colours

function toStudy(r: Row): StudyPrivate {
  return {
    id: r.id as string,
    owner: r.owner as string,
    kind: r.kind as StudyKind,
    title: r.title as string,
    org: r.org as string,
    summary: r.summary as string,
    tag: r.tag as string,
    dye: r.dye as string,
    reward: r.reward as number,
    places: r.places as number,
    minutes: r.minutes as number,
    questions: r.questions ? (JSON.parse(r.questions as string) as Question[]) : undefined,
    externalUrl: (r.external_url as string) ?? undefined,
    completionCode: (r.completion_code as string) ?? undefined,
    brief: (r.brief as string) ?? undefined,
    deliverable: (r.deliverable as Study["deliverable"]) ?? undefined,
    criteria: (r.criteria as string) ?? undefined,
    reviewMode: r.review_mode as Study["reviewMode"],
    status: r.status as Study["status"],
    funded: !!r.funded,
    createdAt: r.created_at as number,
    filled: (r.filled as number) ?? 0,
    approved: (r.approved as number) ?? 0,
  };
}

/** Strip owner-only fields and gold answers before sending a study to workers. */
export function publicStudy(s: StudyPrivate): Study {
  const { completionCode, owner, ...rest } = s;
  void completionCode;
  void owner;
  return {
    ...rest,
    questions: rest.questions?.map((q) => (q.type === "single" ? { ...q, gold: undefined } : q)),
  };
}

const COUNTS = `
  (SELECT COUNT(*) FROM submissions x WHERE x.study_id = s.id AND x.status != 'started') AS filled,
  (SELECT COUNT(*) FROM submissions x WHERE x.study_id = s.id AND x.status = 'approved') AS approved`;

export function listLive(): Study[] {
  const rows = db().prepare(`SELECT s.*, ${COUNTS} FROM studies s WHERE s.status = 'live' ORDER BY s.created_at DESC`).all() as Row[];
  return rows.map(toStudy).map(publicStudy);
}

export function listOwned(owner: string): StudyPrivate[] {
  const rows = db().prepare(`SELECT s.*, ${COUNTS} FROM studies s WHERE s.owner = ? ORDER BY s.created_at DESC`).all(owner) as Row[];
  return rows.map(toStudy);
}

export function getStudy(id: string): StudyPrivate | null {
  const r = db().prepare(`SELECT s.*, ${COUNTS} FROM studies s WHERE s.id = ?`).get(id.toUpperCase()) as Row | undefined;
  return r ? toStudy(r) : null;
}

export type NewStudy = {
  kind: StudyKind;
  title: string;
  org: string;
  summary: string;
  tag?: string;
  reward: number;
  places: number;
  minutes: number;
  questions?: Question[];
  externalUrl?: string;
  brief?: string;
  deliverable?: "text" | "link" | "image";
  criteria?: string;
  reviewMode: "auto" | "manual";
};

export function createStudy(owner: string, s: NewStudy): StudyPrivate {
  const id = newStudyId();
  const count = (db().prepare("SELECT COUNT(*) AS n FROM studies").get() as { n: number }).n;
  db()
    .prepare(
      `INSERT INTO studies (id, owner, kind, title, org, summary, tag, dye, reward, places, minutes, questions, external_url,
        completion_code, brief, deliverable, criteria, review_mode, status, funded, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, ?)`,
    )
    .run(
      id,
      owner,
      s.kind,
      s.title,
      s.org,
      s.summary,
      s.tag ?? "",
      DYES[count % DYES.length],
      s.reward,
      s.places,
      s.minutes,
      s.questions ? JSON.stringify(s.questions) : null,
      s.externalUrl ?? null,
      s.kind === "external" ? newCompletionCode() : null,
      s.brief ?? null,
      s.deliverable ?? null,
      s.criteria ?? null,
      s.reviewMode,
      Date.now(),
    );
  return getStudy(id)!;
}

/** Mark a draft as funded and live. DEMO: funding is not yet a real Fiber invoice. */
export function publishStudy(owner: string, id: string) {
  const s = getStudy(id);
  if (!s || s.owner !== owner) throw new Error("Not found");
  db().prepare("UPDATE studies SET status = 'live', funded = 1 WHERE id = ?").run(s.id);
  return getStudy(s.id)!;
}

export function setStudyStatus(owner: string, id: string, status: "live" | "closed") {
  const s = getStudy(id);
  if (!s || s.owner !== owner) throw new Error("Not found");
  db().prepare("UPDATE studies SET status = ? WHERE id = ?").run(status, s.id);
}

// ---------------------------------------------------------------- submissions

function toSubmission(r: Row): Submission {
  return {
    id: r.id as string,
    studyId: r.study_id as string,
    worker: r.worker as string,
    status: r.status as Submission["status"],
    answers: r.answers ? JSON.parse(r.answers as string) : undefined,
    code: (r.code as string) ?? undefined,
    proof: (r.proof as string) ?? undefined,
    checks: r.checks ? (JSON.parse(r.checks as string) as Check[]) : [],
    reason: (r.reason as string) ?? undefined,
    startedAt: r.started_at as number,
    submittedAt: (r.submitted_at as number) ?? undefined,
  };
}

/** Record that a worker started (or opened the external link). Idempotent. */
export function startSubmission(studyId: string, worker: string): Submission {
  const s = getStudy(studyId);
  if (!s || s.status !== "live") throw new Error("This project is not open");
  const existing = db().prepare("SELECT * FROM submissions WHERE study_id = ? AND worker = ?").get(s.id, worker) as Row | undefined;
  if (existing) return toSubmission(existing);
  if (s.filled >= s.places) throw new Error("All places are taken");
  const id = newId("sub");
  db()
    .prepare("INSERT INTO submissions (id, study_id, worker, status, checks, started_at) VALUES (?, ?, ?, 'started', '[]', ?)")
    .run(id, s.id, worker, Date.now());
  return toSubmission(db().prepare("SELECT * FROM submissions WHERE id = ?").get(id) as Row);
}

function approvedCount(worker: string) {
  return (db().prepare("SELECT COUNT(*) AS n FROM payouts WHERE worker = ?").get(worker) as { n: number }).n;
}

/** Create the payout for an approved submission. DEMO: simulated until the Fiber hub pays for real. */
function payout(sub: Submission, study: StudyPrivate): Payout {
  const existing = db().prepare("SELECT * FROM payouts WHERE submission_id = ?").get(sub.id) as Row | undefined;
  if (existing) return toPayout(existing);
  const id = newId("pay");
  const seconds = Math.round((0.6 + Math.random() * 0.5) * 100) / 100;
  db()
    .prepare(
      "INSERT INTO payouts (id, submission_id, worker, study_id, amount, status, payment_hash, seconds, simulated, created_at) VALUES (?, ?, ?, ?, ?, 'succeeded', NULL, ?, 1, ?)",
    )
    .run(id, sub.id, sub.worker, study.id, study.reward, seconds, Date.now());
  return toPayout(db().prepare("SELECT * FROM payouts WHERE id = ?").get(id) as Row);
}

function toPayout(r: Row): Payout {
  return {
    id: r.id as string,
    submissionId: r.submission_id as string,
    studyId: r.study_id as string,
    studyTitle: (r.title as string) ?? undefined,
    dye: (r.dye as string) ?? undefined,
    amount: r.amount as number,
    status: r.status as Payout["status"],
    paymentHash: (r.payment_hash as string) ?? undefined,
    seconds: (r.seconds as number) ?? undefined,
    simulated: !!r.simulated,
    createdAt: r.created_at as number,
  };
}

export function submit(
  studyId: string,
  worker: string,
  input: { answers?: Record<string, string | number>; code?: string; proof?: string },
): Submission {
  const study = getStudy(studyId);
  if (!study) throw new Error("Not found");
  const sub = startSubmission(study.id, worker);
  if (sub.status !== "started") return { ...sub, payout: getPayoutFor(sub.id) };
  const now = Date.now();
  const verdict = verify({
    kind: study.kind,
    minutes: study.minutes,
    durationSec: (now - sub.startedAt) / 1000,
    reviewMode: study.reviewMode,
    approvedCount: approvedCount(worker),
    questions: study.questions,
    answers: input.answers,
    code: input.code,
    expectedCode: study.completionCode,
    proof: input.proof,
    deliverable: study.deliverable,
  });
  db()
    .prepare("UPDATE submissions SET status = ?, answers = ?, code = ?, proof = ?, checks = ?, reason = ?, submitted_at = ? WHERE id = ?")
    .run(verdict.status, input.answers ? JSON.stringify(input.answers) : null, input.code ?? null, input.proof ?? null, JSON.stringify(verdict.checks), verdict.reason, now, sub.id);
  const updated = toSubmission(db().prepare("SELECT * FROM submissions WHERE id = ?").get(sub.id) as Row);
  return verdict.status === "approved" ? { ...updated, payout: payout(updated, study) } : updated;
}

export function getPayoutFor(submissionId: string): Payout | undefined {
  const r = db().prepare("SELECT * FROM payouts WHERE submission_id = ?").get(submissionId) as Row | undefined;
  return r ? toPayout(r) : undefined;
}

export function mySubmission(studyId: string, worker: string): Submission | null {
  const r = db().prepare("SELECT * FROM submissions WHERE study_id = ? AND worker = ?").get(studyId.toUpperCase(), worker) as Row | undefined;
  if (!r) return null;
  const s = toSubmission(r);
  return { ...s, payout: getPayoutFor(s.id) };
}

export function listSubmissions(owner: string, studyId: string): Submission[] {
  const study = getStudy(studyId);
  if (!study || study.owner !== owner) throw new Error("Not found");
  const rows = db().prepare("SELECT * FROM submissions WHERE study_id = ? AND status != 'started' ORDER BY submitted_at DESC").all(study.id) as Row[];
  return rows.map(toSubmission).map((s) => ({ ...s, payout: getPayoutFor(s.id) }));
}

/** Requester decision on a held submission. Approving pays the worker. */
export function decide(owner: string, submissionId: string, approve: boolean, reason?: string): Submission {
  const r = db().prepare("SELECT * FROM submissions WHERE id = ?").get(submissionId) as Row | undefined;
  if (!r) throw new Error("Not found");
  const sub = toSubmission(r);
  const study = getStudy(sub.studyId);
  if (!study || study.owner !== owner) throw new Error("Not found");
  if (sub.status !== "review") return { ...sub, payout: getPayoutFor(sub.id) };
  const status = approve ? "approved" : "rejected";
  const why = approve ? "Approved by the requester." : reason?.trim() || "Rejected by the requester.";
  db().prepare("UPDATE submissions SET status = ?, reason = ? WHERE id = ?").run(status, why, sub.id);
  const updated = { ...sub, status, reason: why } as Submission;
  return approve ? { ...updated, payout: payout(updated, study) } : updated;
}

export function workerPayouts(worker: string): Payout[] {
  const rows = db()
    .prepare("SELECT p.*, s.title, s.dye FROM payouts p JOIN studies s ON s.id = p.study_id WHERE p.worker = ? ORDER BY p.created_at DESC")
    .all(worker) as Row[];
  return rows.map(toPayout);
}

export function workerSubmissions(worker: string): (Submission & { studyTitle: string; dye: string; reward: number })[] {
  const rows = db()
    .prepare(
      "SELECT x.*, s.title AS study_title, s.dye AS study_dye, s.reward AS study_reward FROM submissions x JOIN studies s ON s.id = x.study_id WHERE x.worker = ? AND x.status != 'started' ORDER BY x.submitted_at DESC",
    )
    .all(worker) as Row[];
  return rows.map((r) => ({ ...toSubmission(r), studyTitle: r.study_title as string, dye: r.study_dye as string, reward: r.study_reward as number }));
}
