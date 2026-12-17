"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import PayoutMoment from "@/components/work/PayoutMoment";
import Cloth from "@/components/loom/Cloth";
import { FOOTER_DYES } from "@/lib/weave";
import { Logo } from "@/components/brand/Logo";
import { api, effectiveUid, fmtCkb, participantCode } from "@/lib/client";
import { useWallet } from "@/lib/wallet/WalletProvider";
import { useSaved } from "@/lib/useSaved";
import { KIND_LABEL, type Answer, type Question, type Study, type Submission } from "@/lib/types";

type Answers = Record<string, Answer>;

/** Worker view of one project: survey, external survey (completion code) or task. */
export default function TaskFlow() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [study, setStudy] = useState<Study | null>(null);
  const [sub, setSub] = useState<Submission | null>(null);
  const [err, setErr] = useState("");
  const [running, setRunning] = useState<null | (() => Promise<Submission>)>(null);

  useEffect(() => {
    api<{ study: Study; submission: Submission | null }>(`/api/studies/${id}`)
      .then((r) => {
        setStudy(r.study);
        setSub(r.submission);
      })
      .catch((e: Error) => setErr(e.message));
  }, [id]);

  const start = useCallback(async () => {
    const r = await api<{ submission: Submission }>(`/api/studies/${id}/start`, { method: "POST" });
    setSub(r.submission);
    return r.submission;
  }, [id]);

  const submit = useCallback(
    (body: { answers?: Answers; code?: string; proof?: string }) => {
      setRunning(() => async () => {
        const s = (await api<{ submission: Submission }>(`/api/studies/${id}/submit`, { body })).submission;
        window.dispatchEvent(new Event("gigearn-notify"));
        return s;
      });
    },
    [id],
  );

  // once it's submitted, the answers kept for a refresh aren't needed
  useEffect(() => {
    if (!study || !sub || sub.status === "started") return;
    localStorage.removeItem(`gigearn.answers.${study.id}`);
    localStorage.removeItem(`gigearn.proof.${study.id}`);
  }, [study, sub]);

  if (err)
    return (
      <main className="mx-auto max-w-lg flex-1 px-4 py-20 text-center">
        <p className="font-display text-2xl font-bold">{err}</p>
        <Link href="/work" className="mt-4 inline-block text-gold">
          Back to projects
        </Link>
      </main>
    );
  if (!study) return <main className="flex-1" />;

  const finished = sub && sub.status !== "started";

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-4 pb-8 pt-4 sm:max-w-2xl sm:px-6 lg:grid lg:max-w-7xl lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)] lg:gap-14 lg:px-10 lg:pt-6">
      {/* one bar across the page; below it the side cards and the task start at the same height */}
      <header className="flex items-center gap-3 lg:col-span-2 lg:mb-10">
        <Link href="/work" className="hidden lg:block" aria-label="GigEarn">
          <Logo />
        </Link>
        <button
          onClick={() => router.push("/work")}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-cream/8 text-lg lg:order-last"
          aria-label="Back to projects"
        >
          ✕
        </button>
        <span className="flex-1 truncate font-mono text-xs text-cream-dim lg:hidden">
          {study.id} · {KIND_LABEL[study.kind]}
        </span>
        <span className="ml-auto rounded-full px-3 py-1.5 font-display text-sm font-extrabold" style={{ background: `${study.dye}22`, color: study.dye }}>
          {fmtCkb(study.reward)} CKB
        </span>
      </header>

      <StudyAside study={study} />

      <div className="flex min-h-[calc(100svh-5rem)] flex-col lg:mx-auto lg:min-h-[calc(100svh-9rem)] lg:w-full lg:max-w-2xl">

        {finished ? (
          <Result study={study} sub={sub} onChange={setSub} />
        ) : study.kind === "survey" ? (
          <Survey study={study} onStart={start} onSubmit={(answers) => submit({ answers })} />
        ) : study.kind === "external" ? (
          <External study={study} sub={sub} onStart={start} onSubmit={(code) => submit({ code })} />
        ) : (
          <Job study={study} sub={sub} onStart={start} onSubmit={(proof) => submit({ proof })} />
        )}
      </div>

      {running && (
        <PayoutMoment
          dye={study.dye}
          reward={study.reward}
          run={running}
          onDone={(payoutId) => {
            if (payoutId) sessionStorage.setItem("gigearn.justWoven", payoutId);
            router.push("/work");
          }}
        />
      )}
    </main>
  );
}

function StudyAside({ study }: { study: Study }) {
  return (
    <aside className="hidden lg:block">
      <div className="sticky top-6 space-y-5">
        <div className="panel overflow-hidden rounded-[28px]">
          <Cloth payouts={FOOTER_DYES.map((dye, i) => ({ id: `s${i}`, amount: 6, dye }))} height={110} />
          <div className="p-6">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em]" style={{ color: study.dye }}>
                {KIND_LABEL[study.kind]} · {study.org}
              </p>
              <span className="rounded-md bg-cream/8 px-2 py-0.5 font-mono text-[11px]">{study.id}</span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-extrabold leading-tight">{study.title}</h2>
            {study.summary && <p className="mt-2 text-sm text-cream/70">{study.summary}</p>}
            <div className="mt-5 flex items-end justify-between">
              <div>
                <span className="font-display text-5xl font-extrabold tabular" style={{ color: study.dye }}>
                  {fmtCkb(study.reward)}
                </span>
                <span className="ml-1.5 font-semibold text-cream-dim">CKB</span>
              </div>
              <span className="text-sm text-cream-dim">
                ~{study.minutes} min · {study.places - study.filled} left
              </span>
            </div>
          </div>
        </div>
        <div className="panel woven rounded-[28px] p-6 text-sm">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-cream-dim">How you get paid</p>
          <p className="mt-3 leading-relaxed text-cream/80">
            {study.kind === "survey" && "Answer honestly. Speed, attention checks and the effort in written answers are checked automatically."}
            {study.kind === "external" && "Open the survey, finish it, then paste the completion code shown on its last page."}
            {study.kind === "job" && "Do the task and submit your proof. The requester reviews it."}{" "}
            {study.reviewMode === "auto" ? "Pass, and you're paid in seconds." : "You're paid the moment it's approved."}
          </p>
          <p className="mt-3 text-xs text-cream-dim">If a submission is held or rejected, you always see why.</p>
        </div>
      </div>
    </aside>
  );
}

function Intro({ study, children }: { study: Study; children: React.ReactNode }) {
  return (
    <section className="rise mt-10 flex-1 lg:mt-0">
      <p className="font-mono text-[11px] uppercase tracking-[0.3em]" style={{ color: study.dye }}>
        {KIND_LABEL[study.kind]} · {study.org}
      </p>
      <h1 className="mt-3 font-display text-[2.1rem] font-extrabold leading-[1.02] tracking-tight [font-stretch:88%] lg:text-5xl">{study.title}</h1>
      {study.summary && <p className="mt-3 text-lg text-cream/70">{study.summary}</p>}
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ survey */

function Survey({ study, onStart, onSubmit }: { study: Study; onStart: () => Promise<Submission>; onSubmit: (a: Answers) => void }) {
  const qs = study.questions ?? [];
  const [i, setI] = useState(-1);
  const [answers, setAnswers] = useState<Answers>({});
  const [busy, setBusy] = useState(false);
  // answers survive a refresh, in this browser only, until they're submitted (see TaskFlow)
  useSaved(`gigearn.answers.${study.id}`, { i, answers }, (v) => {
    setAnswers(v.answers ?? {});
    setI(Math.min(v.i ?? -1, qs.length - 1));
  });

  if (i < 0)
    return (
      <>
        <Intro study={study}>
          <p className="mt-6 text-cream-dim">
            {qs.length} questions · about {study.minutes} minutes
          </p>
        </Intro>
        <Bottom>
          <Primary
           
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onStart();
                setI(0);
              } finally {
                setBusy(false);
              }
            }}
          >
            Start · earn {fmtCkb(study.reward)} CKB
          </Primary>
        </Bottom>
      </>
    );

  const q = qs[i];
  const last = i === qs.length - 1;
  const value = answers[q.id];
  // what counts as answered: a pick, at least one box, a line of text, or a few words for a paragraph
  const ok =
    value !== undefined &&
    (Array.isArray(value)
      ? value.length > 0
      : q.type === "text"
        ? String(value).trim().split(/\s+/).length >= 3
        : q.type === "short"
          ? String(value).trim().length > 0
          : true);

  return (
    <>
      <div className="mt-6 flex items-center gap-1.5">
        {qs.map((qq, k) => (
          <span
            key={qq.id}
            className="h-1.5 flex-1 rounded-full transition-all duration-500"
            style={{ background: k < i || (k === i && ok) ? study.dye : "color-mix(in srgb, var(--cream) 12%, transparent)", boxShadow: k < i ? `0 0 12px ${study.dye}` : "none" }}
          />
        ))}
      </div>
      <section key={q.id} className="rise mt-10 flex-1 lg:mt-0">
        <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim">
          Question {i + 1} of {qs.length}
        </p>
        <h1 className="mt-3 font-display text-[1.9rem] font-extrabold leading-[1.05] tracking-tight [font-stretch:90%] lg:text-5xl">{q.text}</h1>
        <div className="mt-8">
          <QuestionInput q={q} value={value} dye={study.dye} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} />
        </div>
      </section>
      <Bottom>
        {i > 0 && (
          <button onClick={() => setI(i - 1)} className="rounded-full border border-cream/20 px-5 py-4 font-semibold">
            Back
          </button>
        )}
        <Primary disabled={!ok} onClick={() => (last ? onSubmit(answers) : setI(i + 1))}>
          {last ? "Submit & get paid" : "Next"}
        </Primary>
      </Bottom>
    </>
  );
}

/* --------------------------------------------------------- external survey */

function External({ study, sub, onStart, onSubmit }: { study: Study; sub: Submission | null; onStart: () => Promise<Submission>; onSubmit: (code: string) => void }) {
  const [opened, setOpened] = useState(!!sub);
  const [code, setCode] = useState("");
  const participant = participantCode(effectiveUid());
  // GigEarn's own sample form also gets the project, so it can show that project's code at the end
  const sample = /\/sample-survey(\?|$)/.test(study.externalUrl ?? "") ? `&gigearn_project=${study.id}` : "";
  const link = study.externalUrl ? `${study.externalUrl}${study.externalUrl.includes("?") ? "&" : "?"}gigearn_id=${participant}${sample}` : "#";

  return (
    <>
      <Intro study={study}>
        <ol className="mt-8 space-y-4">
          <Step n={1} done={opened} dye={study.dye} title="Open the survey" text="It opens in a new tab. Your GigEarn ID is passed along so the researcher can match your answers." />
          <Step n={2} done={false} dye={study.dye} title="Finish it" text={`About ${study.minutes} minutes. Take your time: rushing is flagged.`} />
          <Step n={3} done={false} dye={study.dye} title="Paste the completion code" text="It's shown on the survey's last page." />
        </ol>
        {opened && (
          <label className="rise mt-8 block">
            <span className="mb-2 block text-sm text-cream-dim">Completion code</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="XXXX-XXXX"
              autoCapitalize="characters"
              className="w-full rounded-2xl border border-cream/15 bg-night/70 px-5 py-4 text-center font-mono text-2xl tracking-[0.3em] outline-none focus:border-gold/60"
            />
          </label>
        )}
      </Intro>
      <Bottom>
        {!opened ? (
          <Primary
           
            onClick={async () => {
              window.open(link, "_blank", "noopener");
              await onStart();
              setOpened(true);
            }}
          >
            Open survey ↗
          </Primary>
        ) : (
          <>
            <a href={link} target="_blank" rel="noopener noreferrer" className="rounded-full border border-cream/20 px-5 py-4 font-semibold">
              Reopen ↗
            </a>
            <Primary disabled={code.replace(/[\s-]/g, "").length < 6} onClick={() => onSubmit(code)}>
              Submit code & get paid
            </Primary>
          </>
        )}
      </Bottom>
    </>
  );
}

/* ---------------------------------------------------------------------- job */

function Job({ study, sub, onStart, onSubmit }: { study: Study; sub: Submission | null; onStart: () => Promise<Submission>; onSubmit: (proof: string) => void }) {
  const [started, setStarted] = useState(!!sub);
  const [proof, setProof] = useState("");
  useSaved(`gigearn.proof.${study.id}`, proof, setProof);
  const ok = study.deliverable === "link" ? /^https?:\/\/\S+\.\S+/.test(proof.trim()) : proof.trim().length >= 20;
  return (
    <>
      <Intro study={study}>
        <div className="panel mt-8 rounded-[24px] p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-cream-dim">Instructions</p>
          <p className="mt-3 whitespace-pre-wrap leading-relaxed">{study.brief}</p>
          {study.criteria && (
            <>
              <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.25em] text-cream-dim">Accepted when</p>
              <p className="mt-2 text-cream/80">{study.criteria}</p>
            </>
          )}
        </div>
        {started && (
          <label className="rise mt-6 block">
            <span className="mb-2 block text-sm text-cream-dim">{study.deliverable === "link" ? "Link to your work" : "Your submission"}</span>
            {study.deliverable === "link" ? (
              <input value={proof} onChange={(e) => setProof(e.target.value)} placeholder="https://…" className="w-full rounded-2xl border border-cream/15 bg-night/70 px-5 py-4 text-lg outline-none focus:border-cream/40" />
            ) : (
              <textarea value={proof} onChange={(e) => setProof(e.target.value)} rows={6} placeholder="Describe what you did and what you found…" className="w-full resize-none rounded-2xl border border-cream/15 bg-night/70 p-5 text-lg leading-relaxed outline-none focus:border-cream/40" />
            )}
          </label>
        )}
      </Intro>
      <Bottom>
        {!started ? (
          <Primary
           
            onClick={async () => {
              await onStart();
              setStarted(true);
            }}
          >
            Start task · {fmtCkb(study.reward)} CKB
          </Primary>
        ) : (
          <Primary disabled={!ok} onClick={() => onSubmit(proof)}>
            Submit for review
          </Primary>
        )}
      </Bottom>
    </>
  );
}

/* ------------------------------------------------------------ result / done */

function Result({ study, sub, onChange }: { study: Study; sub: Submission; onChange: (s: Submission) => void }) {
  // the wallet reports payouts every few seconds, so a payout on its way flips to paid here
  const wallet = useWallet();
  const payout = wallet?.payouts?.find((p) => p.submissionId === sub.id) ?? sub.payout;
  const paid = payout?.status === "succeeded";
  const tone = sub.status === "approved" ? "#22a565" : sub.status === "review" ? "#f5b700" : "#e0492f";
  const title = sub.status === "approved" ? (paid ? "Paid." : "Approved.") : sub.status === "review" ? "Waiting for review." : "Not approved.";
  return (
    <section className="rise mt-10 flex-1 lg:mt-0">
      <p className="font-mono text-[11px] uppercase tracking-[0.3em]" style={{ color: tone }}>
        You already did this one
      </p>
      <h1 className="mt-3 font-display text-5xl font-extrabold tracking-tight [font-stretch:85%]">{title}</h1>
      {sub.reason && <p className="mt-4 text-lg text-cream/75">{sub.reason}</p>}
      {payout && (
        <p className="mt-6 inline-flex items-baseline gap-2 rounded-full bg-kente/10 px-5 py-2.5">
          <span className="font-display text-2xl font-extrabold text-kente">+{fmtCkb(payout.amount)} CKB</span>
          <span className="font-mono text-sm text-cream-dim">
            {paid ? (payout.seconds ? `paid over Fiber in ${payout.seconds.toFixed(2)}s` : "paid over Fiber") : wallet?.detail ?? "on its way to your wallet"}
          </span>
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-2">
        {sub.checks.map((c) => (
          <span key={c.key} className="rounded-full px-3 py-1 text-xs" style={{ background: `${c.status === "pass" ? "#22a565" : c.status === "flag" ? "#f5b700" : "#e0492f"}1a`, color: c.status === "pass" ? "#22a565" : c.status === "flag" ? "#f5b700" : "#e0492f" }}>
            {c.label} · {c.detail}
          </span>
        ))}
      </div>
      {(sub.status === "review" || sub.status === "rejected" || sub.appeal) && <AskReview sub={sub} onChange={onChange} />}
      <Link href="/work" className="mt-10 inline-block rounded-full bg-gold px-6 py-3.5 font-bold text-ink">
        Find more projects
      </Link>
      <span className="sr-only">{study.id}</span>
    </section>
  );
}

/** Ask the researcher to look again (once), and see what they decided. */
function AskReview({ sub, onChange }: { sub: Submission; onChange: (s: Submission) => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const a = sub.appeal;

  if (a) {
    return (
      <div className="mt-8 max-w-xl rounded-2xl border border-cream/10 p-4 text-sm">
        <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-cream-dim">Your review request</p>
        <p className="mt-2 whitespace-pre-wrap text-cream/80">&ldquo;{a.note}&rdquo;</p>
        {!a.doneAt ? (
          <p className="mt-3 text-gold">Waiting for the researcher. If they approve it, you&apos;re paid straight away.</p>
        ) : sub.status === "approved" ? (
          <p className="mt-3 text-kente">The researcher approved it after your request.</p>
        ) : (
          <p className="mt-3 text-cream/75">
            The researcher kept the rejection: <span className="text-cream">{a.reply ?? sub.reason}</span>
          </p>
        )}
      </div>
    );
  }

  const send = async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ submission: Submission }>(`/api/submissions/${sub.id}/appeal`, { body: { note } });
      onChange({ ...sub, ...r.submission, payout: sub.payout });
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="mt-8 block text-sm font-semibold text-gold underline-offset-4 hover:underline">
        Think this is wrong? Ask the researcher to look again
      </button>
    );
  }
  return (
    <div className="mt-8 max-w-xl">
      <label htmlFor="appeal" className="text-sm text-cream-dim">
        Tell the researcher why your work should pass. You can ask once.
      </label>
      <textarea
        id="appeal"
        value={note}
        maxLength={500}
        onChange={(e) => setNote(e.target.value)}
        rows={4}
        placeholder="For example: the question asked for one word, so my answer is short."
        className="mt-2 w-full rounded-2xl border border-cream/15 bg-night/70 p-4 outline-none focus:border-gold/60"
      />
      <div className="mt-1 flex justify-between text-xs text-cream-dim">
        <span className="text-madder">{err}</span>
        <span>{note.trim().length}/500</span>
      </div>
      <div className="mt-3 flex gap-2">
        <button disabled={busy || note.trim().length < 10} onClick={() => void send()} className="rounded-full bg-gold px-5 py-2.5 font-bold text-ink disabled:opacity-40">
          {busy ? "Sending" : "Send to the researcher"}
        </button>
        <button onClick={() => setOpen(false)} className="rounded-full border border-cream/20 px-5 py-2.5 text-sm">
          Cancel
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- pieces */

function Bottom({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-4 mt-8 flex gap-3">{children}</div>;
}

function Primary({ disabled, onClick, children }: { disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className="flex-1 rounded-full bg-gold py-4 font-display text-lg font-extrabold text-ink transition disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function Step({ n, done, dye, title, text }: { n: number; done: boolean; dye: string; title: string; text: string }) {
  return (
    <li className="flex gap-4">
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 font-display font-bold transition"
        style={{ borderColor: dye, background: done ? dye : "transparent", color: done ? "#050506" : dye }}
      >
        {done ? "✓" : n}
      </span>
      <span>
        <span className="block font-display text-lg font-bold">{title}</span>
        <span className="text-cream/65">{text}</span>
      </span>
    </li>
  );
}

function QuestionInput({ q, value, dye, onChange }: { q: Question; value: Answer | undefined; dye: string; onChange: (v: Answer) => void }) {
  if (q.type === "single" || q.type === "multi") {
    // radio buttons pick one; checkboxes pick any number
    const many = q.type === "multi";
    const picked = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
    return (
      <div className="space-y-2.5">
        {many && <p className="text-sm text-cream-dim">Choose all that apply.</p>}
        {q.options.map((o) => {
          const on = picked.includes(o);
          return (
            <button
              key={o}
              role={many ? "checkbox" : "radio"}
              aria-checked={on}
              onClick={() => onChange(many ? (on ? picked.filter((x) => x !== o) : [...picked, o]) : o)}
              className="relative flex w-full items-center gap-4 overflow-hidden rounded-2xl border px-5 py-4 text-left text-lg transition active:scale-[0.98]"
              style={{ borderColor: on ? dye : "color-mix(in srgb, var(--cream) 12%, transparent)", background: on ? `${dye}1f` : "color-mix(in srgb, var(--indigo-800) 55%, transparent)" }}
            >
              <span className="absolute bottom-0 left-0 h-[3px] transition-all duration-500 ease-out" style={{ width: on ? "100%" : "0%", background: dye, boxShadow: `0 0 14px ${dye}` }} />
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center border-2 transition ${many ? "rounded-md" : "rounded-full"}`}
                style={{ borderColor: on ? dye : "color-mix(in srgb, var(--cream) 30%, transparent)", background: on ? dye : "transparent" }}
              >
                {on && (many ? <span className="text-sm font-black leading-none text-ink">✓</span> : <span className="h-2 w-2 rounded-full bg-ink" />)}
              </span>
              {o}
            </button>
          );
        })}
      </div>
    );
  }
  if (q.type === "dropdown") {
    return (
      <select
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-2xl border border-cream/12 bg-dusk/60 px-5 py-4 text-lg outline-none focus:border-cream/35"
        style={{ borderColor: typeof value === "string" && value ? dye : undefined }}
      >
        <option value="" disabled>
          Choose…
        </option>
        {q.options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }
  if (q.type === "scale") {
    const v = typeof value === "number" ? value : 0;
    const points = q.points === 10 ? 10 : 5;
    return (
      <div>
        <div className={`flex justify-between ${points === 10 ? "gap-1.5" : "gap-2"}`}>
          {Array.from({ length: points }, (_, k) => k + 1).map((n) => (
            <button
              key={n}
              onClick={() => onChange(n)}
              className={`flex aspect-square max-h-24 flex-1 items-center justify-center rounded-2xl border font-display font-extrabold transition active:scale-95 ${points === 10 ? "text-lg sm:text-2xl" : "text-2xl"}`}
              style={{
                borderColor: n <= v ? dye : "color-mix(in srgb, var(--cream) 12%, transparent)",
                background: n <= v ? `${dye}${n === v ? "" : "33"}` : "color-mix(in srgb, var(--indigo-800) 55%, transparent)",
                color: n === v ? "#050506" : undefined,
                transform: n === v ? "translateY(-4px)" : undefined,
              }}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="mt-3 flex justify-between text-sm text-cream-dim">
          <span>{q.min}</span>
          <span>{q.max}</span>
        </div>
      </div>
    );
  }
  const text = typeof value === "string" ? value : "";
  if (q.type === "short") {
    return (
      <input
        value={text}
        onChange={(e) => onChange(e.target.value)}
        maxLength={200}
        placeholder={q.placeholder ?? "Your answer"}
        className="w-full rounded-2xl border border-cream/12 bg-dusk/60 px-5 py-4 text-lg outline-none placeholder:text-cream/30 focus:border-cream/35"
      />
    );
  }
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const strength = Math.min(1, words / 25);
  return (
    <div>
      <textarea
        value={text}
        onChange={(e) => onChange(e.target.value)}
        placeholder={q.placeholder ?? "Type your answer…"}
        rows={5}
        className="w-full resize-none rounded-2xl border border-cream/12 bg-dusk/60 p-5 text-lg leading-relaxed outline-none placeholder:text-cream/30 focus:border-cream/35"
      />
      <div className="mt-3 flex items-center gap-3 text-xs text-cream-dim">
        <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-cream/8">
          <div className="absolute inset-y-0 left-0 rounded-full transition-all duration-500" style={{ width: `${Math.max(4, strength * 100)}%`, background: dye, boxShadow: `0 0 12px ${dye}` }} />
        </div>
        <span>{words < 8 ? "Add a little more detail" : words < 20 ? "Good, specific answers pass faster" : "Great detail"}</span>
      </div>
    </div>
  );
}
