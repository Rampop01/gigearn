"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import AppHeader from "@/components/app/AppHeader";
import { StatusPill } from "@/components/studio/StudioHome";
import FundPanel from "./FundPanel";
import { api, fmtCkb } from "@/lib/client";
import { KIND_LABEL, REPORT_REASONS, answerText, hasOptions, type Check, type ReportReason, type StudyPrivate, type Submission } from "@/lib/types";
import ShowMore from "@/components/app/ShowMore";

const TONE: Record<Check["status"], string> = { pass: "#22a565", flag: "#f5b700", fail: "#e0492f" };
const SUB_TONE: Record<Submission["status"], string> = { approved: "#22a565", review: "#f5b700", rejected: "#e0492f", started: "#b9b09c" };
const SUB_LABEL: Record<Submission["status"], string> = { approved: "Paid", review: "On hold", rejected: "Rejected", started: "In progress" };

/** Report the worker behind a submission: pick a reason, add a note. */
function ReportForm({ sub, onDone }: { sub: Submission; onDone: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="mt-4 rounded-2xl border border-madder/30 bg-madder/5 p-4">
      <p className="font-semibold text-madder">Report this worker</p>
      <p className="mt-1 text-xs text-cream/65">
        {sub.status === "approved"
          ? "This worker was already paid over Fiber, and that can't be reversed. "
          : sub.status === "review"
            ? "This also rejects the held submission. "
            : ""}
        They won&apos;t be able to take your projects again. If another researcher reports them too, their work everywhere is held for review, and after reports from 3 researchers their account is paused for 14 days. Reports fade once a worker does good work elsewhere.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {(Object.keys(REPORT_REASONS) as ReportReason[]).map((r) => (
          <button
            key={r}
            onClick={() => setReason(r)}
            className={`rounded-full border px-3 py-1.5 text-xs transition ${reason === r ? "border-madder bg-madder/20 text-cream" : "border-cream/15 text-cream/75"}`}
          >
            {REPORT_REASONS[r]}
          </button>
        ))}
      </div>
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Anything the worker or GigEarn should know (optional)"
        className="mt-3 w-full rounded-full border border-cream/15 bg-transparent px-4 py-2 text-sm outline-none focus:border-madder"
      />
      {err && <p className="mt-2 text-xs text-madder">{err}</p>}
      <button
        disabled={!reason || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await api(`/api/submissions/${sub.id}/report`, { body: { reason, note } });
            onDone();
          } catch (e) {
            setErr((e as Error).message);
            setBusy(false);
          }
        }}
        className="mt-3 rounded-full bg-madder px-5 py-2 text-sm font-bold text-cream disabled:opacity-40"
      >
        {busy ? "Reporting…" : "Report worker"}
      </button>
    </div>
  );
}

/** A live project's wording: title, organisation, summary, question text, a task's brief and criteria. */
function EditWording({ study, onDone }: { study: StudyPrivate; onDone: (saved: boolean) => void }) {
  const [title, setTitle] = useState(study.title);
  const [org, setOrg] = useState(study.org);
  const [summary, setSummary] = useState(study.summary);
  const [questions, setQuestions] = useState(study.questions ?? []);
  const [brief, setBrief] = useState(study.brief ?? "");
  const [criteria, setCriteria] = useState(study.criteria ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const input = "mt-1 w-full rounded-xl border border-cream/12 bg-night/70 px-3 py-2.5 outline-none focus:border-gold/60";

  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      await api(`/api/studies/${study.id}`, { method: "PUT", body: { title, org, summary, questions, brief, criteria } });
      onDone(true);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/70 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => !busy && onDone(false)}>
      <div className="rise panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-[30px] p-6 sm:rounded-[30px] sm:p-8" onClick={(e) => e.stopPropagation()}>
        <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim">Edit wording</p>
        <p className="mt-2 text-sm text-cream/70">
          Workers have already answered at this price and to these questions, so you can fix wording here but not change the reward, places, options or answers. For bigger changes, close this project (unused budget comes back to you) and create a new one.
        </p>
        <div className="mt-6 space-y-4 text-sm">
          <label className="block">
            <span className="text-cream-dim">Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={input} />
          </label>
          <label className="block">
            <span className="text-cream-dim">Organisation</span>
            <input value={org} onChange={(e) => setOrg(e.target.value)} maxLength={80} className={input} />
          </label>
          <label className="block">
            <span className="text-cream-dim">Summary</span>
            <textarea value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={300} rows={2} className={input} />
          </label>
          {questions.map((q, i) => (
            <label key={q.id} className="block">
              <span className="text-cream-dim">
                Question {i + 1}
                {hasOptions(q) ? ` · options: ${q.options.join(", ")}` : ""}
              </span>
              <input value={q.text} onChange={(e) => setQuestions((qs) => qs.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} maxLength={300} className={input} />
            </label>
          ))}
          {study.kind === "job" && (
            <label className="block">
              <span className="text-cream-dim">Task brief</span>
              <textarea value={brief} onChange={(e) => setBrief(e.target.value)} maxLength={4000} rows={5} className={input} />
            </label>
          )}
          {(study.kind === "job" || study.criteria) && (
            <label className="block">
              <span className="text-cream-dim">What a good submission looks like</span>
              <textarea value={criteria} onChange={(e) => setCriteria(e.target.value)} maxLength={1000} rows={3} className={input} />
            </label>
          )}
        </div>
        {err && <p className="mt-4 text-sm text-madder">{err}</p>}
        <div className="mt-6 flex gap-2">
          <button disabled={busy} onClick={() => void save()} className="rounded-full bg-gold px-6 py-3 font-bold text-ink disabled:opacity-50">
            {busy ? "Saving…" : "Save changes"}
          </button>
          <button disabled={busy} onClick={() => onDone(false)} className="rounded-full border border-cream/20 px-6 py-3">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function Copy({ text, label }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={() => {
        void navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
      className="rounded-full bg-cream/10 px-3 py-1.5 text-xs font-semibold transition hover:bg-cream/20"
    >
      {done ? "Copied ✓" : (label ?? "Copy")}
    </button>
  );
}

export default function StudyManage() {
  const { id } = useParams<{ id: string }>();
  const created = useSearchParams().get("created") === "1";
  const router = useRouter();
  const [study, setStudy] = useState<StudyPrivate | null>(null);
  const [closing, setClosing] = useState(false);
  const [owner, setOwner] = useState(true);
  const [subs, setSubs] = useState<Submission[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "review">("all");
  const [limit, setLimit] = useState(20);
  const [editing, setEditing] = useState(false);
  const [origin] = useState(() => (typeof window === "undefined" ? "" : window.location.origin));
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api<{ study: StudyPrivate; owner: boolean }>(`/api/studies/${id}`);
      setStudy(r.study);
      setOwner(r.owner);
      if (r.owner) setSubs((await api<{ submissions: Submission[] }>(`/api/studies/${id}/submissions`)).submissions);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => void load(), 5000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  async function decide(sid: string, approve: boolean, reply = false) {
    let reason: string | undefined;
    if (!approve) {
      // the worker always sees why: no reason, no rejection
      for (;;) {
        const r = prompt(reply ? "Reply to the worker's request. Tell them why it stays rejected:" : "Tell the worker why you're rejecting it. They will see this:");
        if (r === null) return;
        if (r.trim().length >= 5) {
          reason = r.trim();
          break;
        }
      }
    }
    try {
      await api(`/api/submissions/${sid}/decide`, { body: { approve, reason } });
    } catch (e) {
      alert((e as Error).message);
    }
    await load();
  }

  async function toggle(status: "live" | "closed") {
    if (!study) return;
    if (status === "closed" && study.status === "live") {
      const left = study.places - study.approved;
      const refundable = study.fundTx && left > 0;
      const ok = confirm(
        refundable
          ? `Close this project? Workers can't start or finish it after this, and the unused budget for ${left} place${left > 1 ? "s" : ""} goes back to the address you paid from.`
          : "Close this project? Workers can't start or finish it after this.",
      );
      if (!ok) return;
    }
    setClosing(true);
    try {
      await api(`/api/studies/${study.id}`, { method: "PATCH", body: { status } });
    } catch (e) {
      alert((e as Error).message);
    }
    setClosing(false);
    await load();
  }

  function exportCsv() {
    if (!study) return;
    const qs = study.questions ?? [];
    const head = ["submission", "worker_id", "status", "submitted_at", ...(study.kind === "survey" ? qs.map((q) => q.text) : study.kind === "external" ? ["code"] : ["proof"])];
    const rows = subs.map((s) => [
      s.id,
      s.worker,
      s.status,
      s.submittedAt ? new Date(s.submittedAt).toISOString() : "",
      ...(study.kind === "survey" ? qs.map((q) => answerText(s.answers?.[q.id])) : study.kind === "external" ? [s.code ?? ""] : [s.proof ?? ""]),
    ]);
    const csv = [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `${study.id}.csv`;
    a.click();
  }

  if (err) return <main className="mx-auto max-w-3xl flex-1 px-5 py-20 text-center text-madder">{err}</main>;
  if (!study) return <main className="flex-1" />;
  if (!owner)
    return (
      <main className="mx-auto max-w-3xl flex-1 px-5 py-20 text-center">
        <p>This project belongs to another researcher.</p>
        <Link href={`/work/task/${study.id}`} className="mt-4 inline-block text-gold">
          Open it as a worker →
        </Link>
      </main>
    );

  const asked = (s: Submission) => !!s.appeal && !s.appeal.doneAt;
  // held answers, and rejected ones whose worker asked for another look
  const review = subs.filter((s) => s.status === "review" || (s.status === "rejected" && asked(s)));
  const paid = subs.filter((s) => s.status === "approved").length * study.reward;
  const workerLink = `${origin}/work/task/${study.id}`;
  const shown = filter === "review" ? review : subs;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-24 pt-4 sm:px-6 lg:px-10 lg:pt-6">
      <AppHeader />

      {created && (
        <div className="rise mt-8 flex flex-wrap items-center gap-4 overflow-hidden rounded-[22px] border border-kente/30 bg-kente/10 p-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-kente text-lg font-bold text-ink">✓</span>
          <div className="flex-1">
            <p className="font-display text-lg font-bold">Your project is live.</p>
            <p className="text-sm text-cream/75">Workers can find it in their feed or open it directly with its ID or link.</p>
          </div>
        </div>
      )}

      <section className="mt-8 flex flex-wrap items-start justify-between gap-6 lg:mt-10">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/studio" className="text-sm text-cream-dim hover:text-cream">
              ← Projects
            </Link>
            <StatusPill status={study.status} />
          </div>
          <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.3em]" style={{ color: study.dye }}>
            {KIND_LABEL[study.kind]} · {study.org}
          </p>
          <h1 className="mt-2 max-w-3xl font-display text-4xl font-extrabold leading-[0.98] tracking-tight [font-stretch:85%] sm:text-5xl">{study.title}</h1>
        </div>
        <div className="panel flex items-center gap-4 rounded-[22px] p-4">
          <div>
            <p className="text-xs text-cream-dim">Project ID</p>
            <p className="font-mono text-2xl font-bold tracking-wider">{study.id}</p>
          </div>
          <Copy text={study.id} />
        </div>
      </section>

      {study.status === "draft" && !study.funded && (
        <Link href={`/studio/new?edit=${study.id}`} className="mt-6 inline-block rounded-full border border-cream/20 px-5 py-2.5 text-sm font-semibold hover:border-gold/60">
          Edit project
        </Link>
      )}
      {editing && (
        <EditWording
          study={study}
          onDone={(saved) => {
            setEditing(false);
            if (saved) void load();
          }}
        />
      )}

      {study.status === "draft" && (
        <section className="rise mt-8">
          <FundPanel
            studyId={study.id}
            onFunded={() => {
              router.replace(`/studio/${study.id}?created=1`);
              void load();
            }}
          />
        </section>
      )}

      {/* stats */}
      <section className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Places filled", `${study.filled}/${study.places}`],
          ["Approved & paid", String(study.approved)],
          ["Needs you", String(review.length)],
          ["Paid out", `${fmtCkb(paid)} CKB`],
        ].map(([k, v]) => (
          <div key={k} className="panel woven rounded-[22px] p-5">
            <p className="text-sm text-cream-dim">{k}</p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular">{v}</p>
          </div>
        ))}
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* submissions */}
        <section className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex rounded-full bg-night p-1 text-sm">
              {(["all", "review"] as const).map((f) => (
                <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-4 py-1.5 font-semibold ${filter === f ? "bg-cream text-ink" : "text-cream-dim"}`}>
                  {f === "all" ? `All (${subs.length})` : `Needs you (${review.length})`}
                </button>
              ))}
            </div>
            <button onClick={exportCsv} disabled={!subs.length} className="rounded-full border border-cream/20 px-4 py-2 text-sm font-semibold disabled:opacity-40">
              Export CSV
            </button>
          </div>

          {shown.length === 0 ? (
            <div className="panel mt-4 rounded-[24px] p-10 text-center text-cream-dim">
              {filter === "review" ? "Nothing waiting for you." : "No submissions yet. Share the link to get started."}
            </div>
          ) : (
            <>
            <ul className="mt-4 space-y-2">
              {shown.slice(0, limit).map((s) => (
                <li key={s.id} className="panel overflow-hidden rounded-[20px]">
                  <button onClick={() => setOpen(open === s.id ? null : s.id)} className="flex w-full flex-wrap items-center gap-3 p-4 text-left">
                    <span className="h-8 w-1.5 rounded-full" style={{ background: SUB_TONE[s.status] }} />
                    <span className="font-mono text-xs text-cream-dim" title="Worker ID, the same as in your CSV and in your own survey tool">{s.worker}</span>
                    <span className="flex gap-1">
                      {s.checks.map((c) => (
                        <span key={c.key} title={`${c.label}: ${c.detail}`} className="h-2.5 w-2.5 rounded-full" style={{ background: TONE[c.status] }} />
                      ))}
                    </span>
                    <span className="ml-auto rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: `${SUB_TONE[s.status]}1f`, color: SUB_TONE[s.status] }}>
                      {SUB_LABEL[s.status]}
                    </span>
                    {asked(s) && <span className="rounded-full bg-gold/15 px-2.5 py-1 text-xs font-semibold text-gold">Review requested</span>}
                    <span className="text-xs text-cream-dim">{s.submittedAt ? new Date(s.submittedAt).toLocaleString() : ""}</span>
                  </button>
                  {open === s.id && (
                    <div className="border-t border-cream/8 p-4 text-sm">
                      <div className="flex flex-wrap gap-2">
                        {s.checks.map((c) => (
                          <span key={c.key} className="rounded-full px-3 py-1 text-xs" style={{ background: `${TONE[c.status]}1a`, color: TONE[c.status] }}>
                            {c.label} · {c.detail}
                          </span>
                        ))}
                      </div>
                      {s.reason && <p className="mt-3 text-cream/70">{s.reason}</p>}
                      {study.kind === "survey" && (
                        <dl className="mt-4 space-y-3">
                          {(study.questions ?? []).map((q) => (
                            <div key={q.id}>
                              <dt className="text-cream-dim">{q.text}</dt>
                              <dd className="mt-0.5 whitespace-pre-wrap">{answerText(s.answers?.[q.id]) || "–"}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      {study.kind === "external" && <p className="mt-3">Code entered: <code className="font-mono text-gold">{s.code}</code></p>}
                      {study.kind === "job" && <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-night/70 p-4">{s.proof}</p>}
                      {s.appeal && (
                        <div className="mt-4 rounded-2xl border border-gold/30 bg-gold/5 p-4">
                          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-gold">The worker asked you to look again</p>
                          <p className="mt-2 whitespace-pre-wrap">&ldquo;{s.appeal.note}&rdquo;</p>
                          {s.appeal.doneAt && (
                            <p className="mt-2 text-xs text-cream-dim">
                              {s.status === "approved" ? "You approved it after the request." : `You kept the rejection: ${s.appeal.reply ?? s.reason ?? ""}`}
                            </p>
                          )}
                        </div>
                      )}
                      {s.status === "rejected" && asked(s) && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <button onClick={() => void decide(s.id, true)} className="rounded-full bg-gold px-5 py-2.5 font-bold text-ink">
                            Approve and pay {fmtCkb(study.reward)} CKB
                          </button>
                          <button onClick={() => void decide(s.id, false, true)} className="rounded-full border border-madder/50 px-5 py-2.5 font-semibold text-madder">
                            Keep rejected
                          </button>
                        </div>
                      )}
                      {s.status === "review" && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <button onClick={() => void decide(s.id, true)} className="rounded-full bg-gold px-5 py-2.5 font-bold text-ink">
                            Release {fmtCkb(study.reward)} CKB
                          </button>
                          <button onClick={() => void decide(s.id, false)} className="rounded-full border border-madder/50 px-5 py-2.5 font-semibold text-madder">
                            Reject
                          </button>
                        </div>
                      )}
                      {s.report ? (
                        <p className="mt-4 inline-flex rounded-full bg-madder/10 px-3 py-1.5 text-xs text-madder">
                          You reported this worker · {REPORT_REASONS[s.report.reason]}
                        </p>
                      ) : reporting === s.id ? (
                        <ReportForm
                          sub={s}
                          onDone={() => {
                            setReporting(null);
                            void load();
                          }}
                        />
                      ) : (
                        <button onClick={() => setReporting(s.id)} className="mt-4 block text-xs text-cream-dim underline-offset-4 hover:text-madder hover:underline">
                          Report this worker
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
              <ShowMore rest={Math.max(0, shown.length - limit)} size={20} more={() => setLimit((l) => l + 20)} less={limit > 20 ? () => setLimit(20) : undefined} noun="more" />
            </>
          )}
        </section>

        {/* share + settings */}
        <aside className="space-y-4">
          <div className="panel woven rounded-[24px] p-5">
            <p className="font-display text-lg font-bold">Share with workers</p>
            <p className="mt-1 text-sm text-cream-dim">Anyone with this link or the ID {study.id} can open it.</p>
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-night/80 p-2 pl-3">
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{workerLink}</span>
              <Copy text={workerLink} />
            </div>
          </div>

          {study.kind === "external" && study.completionCode && (
            <div className="panel woven rounded-[24px] p-5">
              <p className="font-display text-lg font-bold">Completion code</p>
              <p className="mt-1 text-sm text-cream-dim">Make sure your form&apos;s last page shows this code. Workers paste it on GigEarn to get paid.</p>
              <div className="mt-4 flex items-center justify-between rounded-2xl border border-gold/30 bg-gold/10 px-4 py-3">
                <span className="font-mono text-2xl font-bold tracking-[0.2em] text-gold">{study.completionCode}</span>
                <Copy text={study.completionCode} />
              </div>
              <p className="mt-4 text-sm text-cream-dim">Each worker arrives with their ID in the link:</p>
              <code className="mt-2 block break-all rounded-xl bg-night/80 p-3 font-mono text-xs text-cream/80">
                {study.externalUrl}
                {study.externalUrl?.includes("?") ? "&" : "?"}gigearn_id=<span className="text-gold">WORKER_ID</span>
              </code>
            </div>
          )}

          {study.kind === "job" && study.brief && (
            <div className="panel woven rounded-[24px] p-5">
              <p className="font-display text-lg font-bold">Task brief</p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-cream/75">{study.brief}</p>
            </div>
          )}

          <div className="panel woven rounded-[24px] p-5 text-sm">
            <div className="flex justify-between">
              <span className="text-cream-dim">Reward</span>
              <span className="font-semibold">{fmtCkb(study.reward)} CKB · ~{study.minutes} min</span>
            </div>
            <div className="mt-2 flex justify-between">
              <span className="text-cream-dim">Payment</span>
              <span className="font-semibold">{study.reviewMode === "auto" ? "Instant when checks pass" : "After your approval"}</span>
            </div>
            {study.refund && (
              <div className="mt-4 rounded-2xl bg-night/60 p-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-cream-dim">Unused budget</span>
                  <span className="font-semibold">{fmtCkb(study.refund.ckb)} CKB</span>
                </div>
                {study.refund.tx ? (
                  <a className="mt-1 block truncate font-mono text-kente underline" href={`https://testnet.explorer.nervos.org/transaction/${study.refund.tx}`} target="_blank" rel="noreferrer">
                    Refunded · {study.refund.tx.slice(0, 14)}…
                  </a>
                ) : (
                  <p className="mt-1 text-gold">{study.refund.note ?? "Refund on its way"}</p>
                )}
              </div>
            )}
            {study.status === "live" && (
              <button onClick={() => setEditing(true)} className="mt-4 w-full rounded-full border border-cream/20 py-2.5 font-semibold">
                Edit wording
              </button>
            )}
            {study.status === "live" && (
              <button disabled={closing} onClick={() => void toggle("closed")} className="mt-4 w-full rounded-full border border-cream/20 py-2.5 font-semibold disabled:opacity-50">
                {closing ? "Closing…" : study.fundTx && study.places > study.approved ? "Close and refund unused budget" : "Close project"}
              </button>
            )}
            {study.status === "closed" && study.refund && !study.refund.tx && !study.refund.at && (
              <button disabled={closing} onClick={() => void toggle("closed")} className="mt-4 w-full rounded-full bg-gold py-2.5 font-semibold text-ink disabled:opacity-50">
                {closing ? "Retrying…" : "Retry refund"}
              </button>
            )}
            {study.status === "closed" && !study.refund && (
              <button disabled={closing} onClick={() => void toggle("live")} className="mt-4 w-full rounded-full border border-cream/20 py-2.5 font-semibold disabled:opacity-50">
                Reopen project
              </button>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
