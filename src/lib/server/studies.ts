import "server-only";
import { participantCode } from "@/lib/ids";
import { aiReview } from "./ai-review";
import { all, get, newCompletionCode, newId, newStudyId, run } from "./db";
import { verify } from "./verify";
import { grant } from "@/lib/fiber/treasury";
import { clean, parseStudy } from "./study-input";
import { notify, notifyIfFilled } from "./notify";
import { FEE_RATE, MIN_FUNDING_CKB, REPORT_REASONS, type Answer, type Check, type Payout, type Question, type ReportReason, type Study, type StudyKind, type StudyPrivate, type Submission } from "@/lib/types";

type Row = Record<string, unknown>;

const DYES = ["#f5b700", "#22a565", "#e0492f", "#4a86e8"]; // gold, green, madder, indigo: readable on both themes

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
    onFail: (r.on_fail as Study["onFail"]) ?? "hold",
    status: r.status as Study["status"],
    funded: !!r.funded,
    fundTx: (r.fund_tx as string) ?? undefined,
    fundFrom: (r.fund_from as string) ?? undefined,
    fundCkb: (r.fund_ckb as number) ?? undefined,
    refund:
      r.refund_ckb !== null && r.refund_ckb !== undefined
        ? { ckb: r.refund_ckb as number, tx: (r.refund_tx as string) ?? undefined, note: (r.refund_note as string) ?? undefined, at: (r.refunded_at as number) ?? undefined }
        : undefined,
    createdAt: r.created_at as number,
    filled: (r.filled as number) ?? 0,
    approved: (r.approved as number) ?? 0,
  };
}

/** Strip owner-only fields and gold answers before sending a study to workers. */
export function publicStudy(s: StudyPrivate): Study {
  const { completionCode, owner, fundTx, fundFrom, fundCkb, refund, ...rest } = s;
  void completionCode;
  void owner;
  void fundFrom;
  void fundCkb;
  void refund;
  void fundTx;
  return {
    ...rest,
    questions: rest.questions?.map((q) => (q.type === "single" ? { ...q, gold: undefined } : q)),
  };
}

const COUNTS = `
  (SELECT COUNT(*) FROM submissions x WHERE x.study_id = s.id AND x.status IN ('approved', 'review')) AS filled,
  (SELECT COUNT(*) FROM submissions x WHERE x.study_id = s.id AND x.status = 'approved') AS approved`;

/** Shown to workers once a researcher has decided this many submissions. */
const RATE_AFTER = 5;

/** Share of decided submissions a researcher approved, across all their projects (null until there are enough). */
async function approvalRate(owner: string): Promise<number | null> {
  const r = await get<{ ok: number; decided: number }>(
    `SELECT COUNT(*) FILTER (WHERE x.status = 'approved') AS ok,
            COUNT(*) FILTER (WHERE x.status IN ('approved', 'rejected')) AS decided
     FROM submissions x JOIN studies s ON s.id = x.study_id WHERE s.owner = ?`,
    owner,
  );
  return r && r.decided >= RATE_AFTER ? Math.round((r.ok / r.decided) * 100) : null;
}

export async function listLive(): Promise<Study[]> {
  const rows = await all(`SELECT s.*, ${COUNTS} FROM studies s WHERE s.status = 'live' ORDER BY s.created_at DESC`);
  const rates = new Map<string, number | null>();
  const out: Study[] = [];
  for (const st of rows.map(toStudy)) {
    if (!rates.has(st.owner)) rates.set(st.owner, await approvalRate(st.owner));
    out.push({ ...publicStudy(st), approvalRate: rates.get(st.owner) ?? undefined });
  }
  return out;
}

export async function listOwned(owner: string): Promise<StudyPrivate[]> {
  const rows = await all(`SELECT s.*, ${COUNTS} FROM studies s WHERE s.owner = ? ORDER BY s.created_at DESC`, owner);
  return rows.map(toStudy);
}

export async function getStudy(id: string): Promise<StudyPrivate | null> {
  const r = await get(`SELECT s.*, ${COUNTS} FROM studies s WHERE s.id = ?`, id.toUpperCase());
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
  /** The researcher's own code from their survey's last page; GigEarn makes one if it's missing. */
  completionCode?: string;
  brief?: string;
  deliverable?: "text" | "link" | "image";
  criteria?: string;
  reviewMode: "auto" | "manual";
  onFail?: "hold" | "reject";
};

export async function createStudy(owner: string, s: NewStudy): Promise<StudyPrivate> {
  const id = newStudyId();
  const count = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM studies"))?.n ?? 0;
  await run(
    `INSERT INTO studies (id, owner, kind, title, org, summary, tag, dye, reward, places, minutes, questions, external_url,
      completion_code, brief, deliverable, criteria, review_mode, on_fail, status, funded, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, ?)`,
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
    s.kind === "external" ? (s.completionCode ?? newCompletionCode()) : null,
    s.brief ?? null,
    s.deliverable ?? null,
    s.criteria ?? null,
    s.reviewMode,
    s.onFail === "reject" ? "reject" : "hold",
    Date.now(),
  );
  return (await getStudy(id))!;
}

/*
  Editing a project. A draft (not paid for yet) can change anything but its type: the amount to
  pay is worked out from its reward and places when the researcher funds it. Once it's funded,
  workers have answered at that price and to those questions, so only the wording can change:
  title, organisation, summary, the text of each question (not its options or answer), and a
  task's brief and criteria.
*/
export async function editStudy(owner: string, id: string, b: Partial<NewStudy>): Promise<StudyPrivate> {
  const s = await getStudy(id);
  if (!s || s.owner !== owner) throw new Error("Not found");
  if (s.status === "closed") throw new Error("This project is closed");

  if (!s.funded) {
    const n = parseStudy({ ...b, kind: s.kind });
    await run(
      `UPDATE studies SET title = ?, org = ?, summary = ?, reward = ?, places = ?, minutes = ?, questions = ?, external_url = ?,
        completion_code = COALESCE(?, completion_code), brief = ?, deliverable = ?, criteria = ?, review_mode = ?, on_fail = ? WHERE id = ? AND funded = 0`,
      n.title,
      n.org,
      n.summary,
      n.reward,
      n.places,
      n.minutes,
      n.questions ? JSON.stringify(n.questions) : null,
      n.externalUrl ?? null,
      n.completionCode ?? null,
      n.brief ?? null,
      n.deliverable ?? null,
      n.criteria ?? null,
      n.reviewMode,
      n.onFail === "reject" ? "reject" : "hold",
      s.id,
    );
    return (await getStudy(s.id))!;
  }

  const title = b.title === undefined ? s.title : clean(b.title, 120);
  if (title.length < 4) throw new Error("Give your project a title");
  const given = Array.isArray(b.questions) ? b.questions : [];
  const questions = (s.questions ?? []).map((q, i): Question => {
    const g = given[i];
    if (!g) return q;
    const text = clean(g.text, 300) || q.text;
    if (q.type === "scale" && g.type === "scale") return { ...q, text, min: clean(g.min, 40) || q.min, max: clean(g.max, 40) || q.max };
    return { ...q, text };
  });
  const brief = s.kind === "job" && b.brief !== undefined ? clean(b.brief, 4000) : s.brief;
  if (s.kind === "job" && (brief ?? "").length < 20) throw new Error("Describe the task in a few sentences");
  await run(
    "UPDATE studies SET title = ?, org = ?, summary = ?, questions = ?, brief = ?, criteria = ? WHERE id = ?",
    title,
    b.org === undefined ? s.org : clean(b.org, 80) || s.org,
    b.summary === undefined ? s.summary : clean(b.summary, 300),
    s.questions ? JSON.stringify(questions) : null,
    brief ?? null,
    b.criteria === undefined ? (s.criteria ?? null) : clean(b.criteria, 1000) || null,
    s.id,
  );
  return (await getStudy(s.id))!;
}

export async function setStudyStatus(owner: string, id: string, status: "live" | "closed") {
  const s = await getStudy(id);
  if (!s || s.owner !== owner) throw new Error("Not found");
  if (status === "closed") return closeAndRefund(s);
  if (!s.funded) throw new Error("Fund the project to publish it");
  if (s.refund) throw new Error("This project's unused budget was refunded. Create a new project to run it again");
  await run("UPDATE studies SET status = 'live' WHERE id = ?", s.id);
}

/*
  Closing a funded project sends back what wasn't used: the reward and fee for every place
  nobody was paid for, from the treasury to the address that paid for the project. Submissions
  on hold may still need the budget, so they are decided first. The refund is claimed in the
  database before it is sent, so closing twice can't send it twice; if sending fails the claim
  is released and closing again retries it.
*/
async function closeAndRefund(s: StudyPrivate) {
  const n = await get<{ review: number; approved: number }>(
    "SELECT COUNT(*) FILTER (WHERE status = 'review') AS review, COUNT(*) FILTER (WHERE status = 'approved') AS approved FROM submissions WHERE study_id = ?",
    s.id,
  );
  if (n?.review) throw new Error(`Decide the ${n.review} submission${n.review > 1 ? "s" : ""} on hold first. ${n.review > 1 ? "They" : "It"} may still need the budget`);
  const asks = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM submissions WHERE study_id = ? AND status = 'rejected' AND appeal_at IS NOT NULL AND appeal_done_at IS NULL", s.id))?.n ?? 0;
  if (asks) throw new Error(`Answer the ${asks} review request${asks > 1 ? "s" : ""} first. A worker asked you to look again, and approving may still need the budget`);
  await run("UPDATE studies SET status = 'closed' WHERE id = ?", s.id);
  if (!s.funded || !s.fundFrom || s.refund?.tx) return;

  const unused = Math.max(0, s.places - (n?.approved ?? 0));
  const ckb = Math.min(s.fundCkb ?? Infinity, Math.round(unused * s.reward * (1 + FEE_RATE) * 100) / 100);
  if (ckb <= 0) return;
  const claimed = await run("UPDATE studies SET refunded_at = ?, refund_ckb = ?, refund_note = NULL WHERE id = ? AND refunded_at IS NULL", Date.now(), ckb, s.id);
  if (claimed !== 1) return;
  if (ckb < MIN_FUNDING_CKB) {
    await run("UPDATE studies SET refund_note = ? WHERE id = ?", `Too small to send on CKB: a transfer needs at least ${MIN_FUNDING_CKB} CKB`, s.id);
    return;
  }
  try {
    const tx = await grant(s.fundFrom, ckb.toFixed(2));
    await run("UPDATE studies SET refund_tx = ? WHERE id = ?", tx, s.id);
    await notify(s.owner, `refund:${s.id}`, {
      title: `${ckb} CKB refunded`,
      body: `The unused budget of “${s.title}” is on its way back to the address that paid for it.`,
      href: `/studio/${s.id}`,
    });
  } catch (e) {
    await run("UPDATE studies SET refunded_at = NULL, refund_note = ? WHERE id = ?", `Refund didn't send: ${(e as Error).message}`.slice(0, 300), s.id);
    throw new Error("The project is closed, but the refund didn't send. Close it again to retry");
  }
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
    appeal: r.appeal
      ? { note: r.appeal as string, at: r.appeal_at as number, reply: (r.appeal_reply as string) ?? undefined, doneAt: (r.appeal_done_at as number) ?? undefined }
      : undefined,
  };
}

const submissionById = async (id: string) => {
  const r = await get("SELECT * FROM submissions WHERE id = ?", id);
  return r ? toSubmission(r) : undefined;
};

// ---------------------------------------------------------------- reports

/** After reports from this many different researchers, a worker can't start new projects. */
export const PAUSE_AFTER_REPORTS = 3;
/** Reported by this many different researchers: their work is held everywhere. */
export const FLAG_AFTER_REPORTS = 2;
/** A report stops counting once the worker has this many approved submissions since it. */
const REPORT_FADES_AFTER = 5;
const PAUSE_DAYS = 14;

/** Reports that still count: one per researcher, dropping any the worker has since worked past. */
async function activeReports(worker: string): Promise<{ owner: string; created_at: number }[]> {
  return all<{ owner: string; created_at: number }>(
    `SELECT r.owner, MAX(r.created_at) AS created_at FROM reports r WHERE r.worker = ? GROUP BY r.owner
     HAVING (SELECT COUNT(*) FROM payouts p WHERE p.worker = ? AND p.created_at > MAX(r.created_at)) < ?`,
    worker,
    worker,
    REPORT_FADES_AFTER,
  );
}

/** How many different researchers have reported this worker (reports that still count). */
export async function reportedBy(worker: string): Promise<number> {
  return (await activeReports(worker)).length;
}

/** When a paused worker can start projects again, or null if they aren't paused. */
async function pausedUntil(worker: string): Promise<number | null> {
  const active = await activeReports(worker);
  if (active.length < PAUSE_AFTER_REPORTS) return null;
  const until = Math.max(...active.map((r) => r.created_at)) + PAUSE_DAYS * 86_400_000;
  return until > Date.now() ? until : null;
}

async function reportedByOwner(worker: string, owner: string): Promise<boolean> {
  return !!(await get("SELECT 1 FROM reports WHERE worker = ? AND owner = ?", worker, owner));
}

/**
 * A researcher reports the worker behind one of their submissions. If it's still held, it's
 * rejected with the report as the reason. A payment already sent over Fiber can't be pulled back.
 */
export async function reportWorker(owner: string, submissionId: string, reason: ReportReason, note?: string): Promise<Submission> {
  const sub = await submissionById(submissionId);
  if (!sub) throw new Error("Not found");
  const study = await getStudy(sub.studyId);
  if (!study || study.owner !== owner) throw new Error("Not found");
  if (!(reason in REPORT_REASONS)) throw new Error("Pick a reason");
  await run(
    `INSERT INTO reports (id, submission_id, worker, owner, study_id, reason, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (submission_id) DO NOTHING`,
    newId("rep"),
    sub.id,
    sub.worker,
    owner,
    study.id,
    reason,
    note?.trim() || null,
    Date.now(),
  );
  if (sub.status === "review") {
    const why = `Rejected and reported by the researcher: ${REPORT_REASONS[reason].toLowerCase()}.${note?.trim() ? ` ${note.trim()}` : ""}`;
    await run("UPDATE submissions SET status = 'rejected', reason = ? WHERE id = ? AND status = 'review'", why, sub.id);
  }
  return forResearcher(await withExtras((await submissionById(sub.id))!));
}

async function reportFor(submissionId: string): Promise<Submission["report"]> {
  const r = await get<{ reason: ReportReason; note: string | null }>("SELECT reason, note FROM reports WHERE submission_id = ?", submissionId);
  return r ? { reason: r.reason, note: r.note ?? undefined } : undefined;
}

/** What a researcher may see of a submission: the worker's public ID, never their private one. */
export function forResearcher(s: Submission): Submission {
  return { ...s, worker: participantCode(s.worker) };
}

async function withExtras(s: Submission): Promise<Submission> {
  return { ...s, payout: await getPayoutFor(s.id), report: await reportFor(s.id) };
}

/** Record that a worker started (or opened the external link). Idempotent. */
export async function startSubmission(studyId: string, worker: string): Promise<Submission> {
  const s = await getStudy(studyId);
  if (!s || s.status !== "live") throw new Error("This project is not open");
  const existing = await get("SELECT * FROM submissions WHERE study_id = ? AND worker = ?", s.id, worker);
  if (existing) return toSubmission(existing);
  const paused = await pausedUntil(worker);
  if (paused) {
    const day = new Date(paused).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
    throw new Error(`Your account is paused until ${day} because ${PAUSE_AFTER_REPORTS} researchers reported your work. You can start new projects again after that.`);
  }
  if (await reportedByOwner(worker, s.owner)) throw new Error("This researcher isn't accepting your submissions.");
  if (s.filled >= s.places) throw new Error("All places are taken");
  const id = newId("sub");
  // two taps at once: the unique (study, worker) pair keeps one, and both get it back
  await run(
    "INSERT INTO submissions (id, study_id, worker, status, checks, started_at) VALUES (?, ?, ?, 'started', '[]', ?) ON CONFLICT (study_id, worker) DO NOTHING",
    id,
    s.id,
    worker,
    Date.now(),
  );
  return toSubmission((await get("SELECT * FROM submissions WHERE study_id = ? AND worker = ?", s.id, worker))!);
}

async function approvedCount(worker: string) {
  return (await get<{ n: number }>("SELECT COUNT(*) AS n FROM payouts WHERE worker = ?", worker))?.n ?? 0;
}

/** Queue the payout for an approved submission. payQueued() (payouts.ts) sends it over Fiber. */
async function payout(sub: Submission, study: StudyPrivate): Promise<Payout> {
  await run(
    `INSERT INTO payouts (id, submission_id, worker, study_id, amount, status, simulated, created_at) VALUES (?, ?, ?, ?, ?, 'queued', 0, ?)
     ON CONFLICT (submission_id) DO NOTHING`,
    newId("pay"),
    sub.id,
    sub.worker,
    study.id,
    study.reward,
    Date.now(),
  );
  return (await getPayoutFor(sub.id))!;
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
    error: (r.error as string) ?? undefined,
    createdAt: r.created_at as number,
  };
}

/** What the AI check reads: each written answer with its question, or a task's proof with its brief. */
function writtenItems(study: Study, input: { answers?: Record<string, Answer>; proof?: string }) {
  if (study.kind === "job") {
    if (study.deliverable === "link") return [];
    return [{ asked: [study.brief, study.criteria && `What counts as done: ${study.criteria}`].filter(Boolean).join("\n"), answer: input.proof ?? "" }];
  }
  if (study.kind !== "survey") return [];
  return (study.questions ?? []).filter((q) => q.type === "text" || q.type === "short").map((q) => ({ asked: q.text, answer: String(input.answers?.[q.id] ?? "") }));
}

export async function submit(
  studyId: string,
  worker: string,
  input: { answers?: Record<string, Answer>; code?: string; proof?: string },
): Promise<Submission> {
  const study = await getStudy(studyId);
  if (!study) throw new Error("Not found");
  const sub = await startSubmission(study.id, worker);
  if (sub.status !== "started") return { ...sub, payout: await getPayoutFor(sub.id) };
  const ai = await aiReview({ title: study.title, items: writtenItems(study, input) });
  const now = Date.now();
  const verdict = verify({
    kind: study.kind,
    minutes: study.minutes,
    durationSec: (now - sub.startedAt) / 1000,
    reviewMode: study.reviewMode,
    onFail: study.onFail,
    approvedCount: await approvedCount(worker),
    reportedBy: await reportedBy(worker),
    questions: study.questions,
    answers: input.answers,
    code: input.code,
    expectedCode: study.completionCode,
    proof: input.proof,
    deliverable: study.deliverable,
    ai,
  });
  // only the first submit counts: a double tap finds the row already moved on from 'started'
  const changed = await run(
    "UPDATE submissions SET status = ?, answers = ?, code = ?, proof = ?, checks = ?, reason = ?, submitted_at = ? WHERE id = ? AND status = 'started'",
    verdict.status,
    input.answers ? JSON.stringify(input.answers) : null,
    input.code ?? null,
    input.proof ?? null,
    JSON.stringify(verdict.checks),
    verdict.reason,
    now,
    sub.id,
  );
  const updated = (await submissionById(sub.id))!;
  if (changed === 1) await notifySubmitted(updated, study);
  if (changed === 1 && verdict.status === "approved") {
    const p = await payout(updated, study);
    await notifyIfFilled(study.id);
    return { ...updated, payout: p };
  }
  return { ...updated, payout: await getPayoutFor(updated.id) };
}

export async function getPayoutFor(submissionId: string): Promise<Payout | undefined> {
  const r = await get("SELECT * FROM payouts WHERE submission_id = ?", submissionId);
  return r ? toPayout(r) : undefined;
}

export async function mySubmission(studyId: string, worker: string): Promise<Submission | null> {
  const r = await get("SELECT * FROM submissions WHERE study_id = ? AND worker = ?", studyId.toUpperCase(), worker);
  if (!r) return null;
  const s = toSubmission(r);
  return { ...s, payout: await getPayoutFor(s.id) };
}

export async function listSubmissions(owner: string, studyId: string): Promise<Submission[]> {
  const study = await getStudy(studyId);
  if (!study || study.owner !== owner) throw new Error("Not found");
  const rows = await all("SELECT * FROM submissions WHERE study_id = ? AND status != 'started' ORDER BY submitted_at DESC", study.id);
  return (await Promise.all(rows.map(toSubmission).map(withExtras))).map(forResearcher);
}

/** Requester decision on a held submission. Approving pays the worker. */
/** Tell the worker how their submission went (unless it was paid: that notifies when the money lands) and the researcher if it needs them. */
/** "Some reason." -> "Some reason", so it can sit inside a longer sentence. */
const bare = (t: string) => t.trim().replace(/[.\s]+$/, "");

async function notifySubmitted(sub: Submission, study: StudyPrivate) {
  if (sub.status === "review") {
    await notify(sub.worker, `held:${sub.id}`, {
      title: "Your answer is waiting for review",
      body: `“${study.title}”: ${bare(sub.reason ?? "a check needs the researcher to look")}. If they approve it, you're paid straight away.`,
      href: `/work/task/${study.id}`,
    });
    await notify(study.owner, `needs:${sub.id}`, {
      title: "An answer needs your decision",
      body: `On “${study.title}”: ${bare(
        sub.checks
          .filter((c) => c.status !== "pass")
          .map((c) => `${c.label}: ${c.detail}`)
          .join("; ") || "a check flagged it",
      )}. Release or reject it.`,
      href: `/studio/${study.id}`,
    });
  } else if (sub.status === "rejected") {
    await notify(sub.worker, `rejected:${sub.id}`, {
      title: "Your answer wasn't approved",
      body: `“${study.title}”: ${bare(sub.reason ?? "it didn't pass the checks")}. You can ask the researcher to look again.`,
      href: `/work/task/${study.id}`,
    });
  }
}

/*
  A worker whose submission is on hold or rejected can ask the researcher to look again, once,
  with a short message. The researcher then approves (the worker is paid over Fiber as usual) or
  keeps the rejection with a reply the worker sees. See decide().
*/
export async function requestReview(worker: string, submissionId: string, note: string): Promise<Submission> {
  const sub = await submissionById(submissionId);
  if (!sub || sub.worker !== worker) throw new Error("Not found");
  if (sub.status !== "review" && sub.status !== "rejected") throw new Error("Only a held or rejected submission can be reviewed again");
  if (sub.appeal) throw new Error("You already asked for a review of this one");
  const text = note.trim();
  if (text.length < 10) throw new Error("Tell the researcher a little more (at least 10 characters)");
  if (text.length > 500) throw new Error("Keep it under 500 characters");
  const study = await getStudy(sub.studyId);
  if (!study) throw new Error("Not found");
  if (sub.status === "rejected" && (study.status !== "live" || study.refund)) throw new Error("This project has closed, so it can't be reviewed again");
  const asked = await run("UPDATE submissions SET appeal = ?, appeal_at = ? WHERE id = ? AND appeal_at IS NULL", text, Date.now(), sub.id);
  if (asked === 1)
    await notify(study.owner, `appeal:${sub.id}`, {
      title: "A worker asked you to look again",
      body: `On “${study.title}”: ${text}`,
      href: `/studio/${study.id}`,
    });
  return (await submissionById(sub.id))!;
}

export async function decide(owner: string, submissionId: string, approve: boolean, reason?: string): Promise<Submission> {
  const sub = await submissionById(submissionId);
  if (!sub) throw new Error("Not found");
  const study = await getStudy(sub.studyId);
  if (!study || study.owner !== owner) throw new Error("Not found");
  const asked = sub.appeal && !sub.appeal.doneAt;
  if (sub.status !== "review" && !(sub.status === "rejected" && asked)) return { ...sub, payout: await getPayoutFor(sub.id) };
  if (!approve && (reason?.trim().length ?? 0) < 5) throw new Error("Tell the worker why you're rejecting it");
  if (approve && sub.status === "rejected") {
    // a rejected answer gave its place back: approving it needs a free place and the budget still here
    if (study.refund) throw new Error("This project's unused budget was already refunded");
    if (study.filled >= study.places) throw new Error("All places are taken, so there's no budget left to pay this one");
  }
  const status = approve ? "approved" : "rejected";
  const why = approve ? (sub.status === "rejected" ? "Approved after review by the researcher." : "Released by the researcher.") : reason?.trim() || "Rejected by the researcher.";
  const changed = await run(
    `UPDATE submissions SET status = ?, reason = ?${asked ? ", appeal_done_at = ?, appeal_reply = ?" : ""} WHERE id = ? AND status = ?${asked ? " AND appeal_done_at IS NULL" : ""}`,
    ...(asked ? [status, why, Date.now(), approve ? null : why, sub.id, sub.status] : [status, why, sub.id, sub.status]),
  );
  const updated = (await submissionById(sub.id))!;
  if (changed === 1 && approve) {
    const p = await payout(updated, study);
    if (p?.status !== "succeeded")
      await notify(updated.worker, `approved:${sub.id}`, {
        title: asked ? "Your review request was approved" : "The researcher approved your answer",
        body: `“${study.title}”: ${study.reward} CKB is yours. It arrives as soon as your wallet is online.`,
        href: `/work/task/${study.id}`,
      });
    await notifyIfFilled(study.id);
    return { ...updated, payout: p };
  }
  if (changed === 1)
    await notify(updated.worker, asked ? `appeal_reply:${sub.id}` : `rejected:${sub.id}`, {
      title: asked ? "The researcher answered your review request" : "Your answer wasn't approved",
      body: `“${study.title}”: ${why}`,
      href: `/work/task/${study.id}`,
    });
  return { ...updated, payout: await getPayoutFor(updated.id) };
}

export async function workerPayouts(worker: string): Promise<Payout[]> {
  const rows = await all(
    "SELECT p.*, s.title, s.dye FROM payouts p JOIN studies s ON s.id = p.study_id WHERE p.worker = ? ORDER BY p.created_at DESC",
    worker,
  );
  return rows.map(toPayout);
}

export async function workerSubmissions(worker: string): Promise<(Submission & { studyTitle: string; dye: string; reward: number })[]> {
  const rows = await all(
    "SELECT x.*, s.title AS study_title, s.dye AS study_dye, s.reward AS study_reward FROM submissions x JOIN studies s ON s.id = x.study_id WHERE x.worker = ? AND x.status != 'started' ORDER BY x.submitted_at DESC",
    worker,
  );
  return rows.map((r) => ({ ...toSubmission(r), studyTitle: r.study_title as string, dye: r.study_dye as string, reward: r.study_reward as number }));
}
