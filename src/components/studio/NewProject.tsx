"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import AppHeader from "@/components/app/AppHeader";
import KindArt from "@/components/studio/KindArt";
import { KINDS } from "@/components/studio/StudioHome";
import { api } from "@/lib/client";
import { useSaved } from "@/lib/useSaved";
import { FEE_RATE, hasOptions, type Question, type StudyKind, type StudyPrivate } from "@/lib/types";
import { CODE_HINT, CODE_OK, confirmationText, newCode } from "@/lib/ids";

const STEPS = ["Type", "Content", "People & pay", "Review & fund"];

const TEMPLATE: Question[] = [
  { id: "q1", type: "single", text: "How often do you …?", options: ["Daily", "Weekly", "Monthly", "Rarely"] },
  { id: "q2", type: "scale", text: "How satisfied are you with …?", min: "Not at all", max: "Very" },
  { id: "q3", type: "text", text: "What would you change about …, and why?" },
];

// attention checks: each one added uses the next wording, so several in one survey don't repeat
const ATTENTION: Question[] = [
  { id: "qa", type: "single", text: "To show you're reading carefully, please choose “Rarely”.", options: ["Always", "Often", "Rarely", "Never"], gold: "Rarely" },
  { id: "qa", type: "single", text: "To check you're paying attention, select “Blue”.", options: ["Red", "Blue", "Green", "Yellow"], gold: "Blue" },
  { id: "qa", type: "single", text: "Please pick “Agree” for this one.", options: ["Disagree", "Not sure", "Agree"], gold: "Agree" },
  { id: "qa", type: "single", text: "What is 2 + 3? Choose the right answer.", options: ["4", "5", "6"], gold: "5" },
];

// question types offered, as in Google Forms (an attention check is its own button)
const TYPES: [Question["type"], string][] = [
  ["single", "Multiple choice"],
  ["multi", "Checkboxes"],
  ["dropdown", "Dropdown"],
  ["short", "Short answer"],
  ["text", "Paragraph"],
  ["scale", "Linear scale"],
];

/** Change a question's type, keeping its text and, where they still make sense, its options. */
function convert(q: Question, type: Question["type"]): Question {
  const base = { id: q.id, text: q.text };
  const options = hasOptions(q) ? q.options : ["", ""];
  if (type === "single" || type === "multi" || type === "dropdown") return { ...base, type, options };
  if (type === "scale") return { ...base, type, min: "", max: "", points: 5 };
  return { ...base, type };
}

const field =
  "w-full rounded-2xl border border-cream/12 bg-night/70 px-4 py-3.5 text-base outline-none transition placeholder:text-cream/30 focus:border-gold/60 focus:bg-night";

export default function NewProject() {
  const router = useRouter();
  const params = useSearchParams();
  const initial = (["survey", "external", "job"] as const).find((k) => k === params.get("kind"));
  // ?edit=GE-XXXXX reopens an unpaid draft in this form
  const editId = params.get("edit");
  const [step, setStep] = useState(initial || editId ? 1 : 0);
  const [loading, setLoading] = useState(!!editId);
  const [kind, setKind] = useState<StudyKind>(initial ?? "survey");
  const [title, setTitle] = useState("");
  const [org, setOrg] = useState("");
  const [summary, setSummary] = useState("");
  const [questions, setQuestions] = useState<Question[]>(TEMPLATE);
  const [externalUrl, setExternalUrl] = useState("");
  const [ownCode, setOwnCode] = useState("");
  const [copied, setCopied] = useState("");
  // an outside survey always starts with a ready-made code (after any saved form is restored)
  useEffect(() => {
    if (kind !== "external" || ownCode) return;
    const t = setTimeout(() => setOwnCode((c) => c || newCode()), 60);
    return () => clearTimeout(t);
  }, [kind, ownCode]);
  function copy(what: string, text: string) {
    void navigator.clipboard?.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(""), 1500);
  }
  const [brief, setBrief] = useState("");
  const [deliverable, setDeliverable] = useState<"text" | "link">("text");
  const [criteria, setCriteria] = useState("");
  const [reward, setReward] = useState(10);
  const [places, setPlaces] = useState(50);
  const [minutes, setMinutes] = useState(5);
  const [reviewMode, setReviewMode] = useState<"auto" | "manual">("auto");
  const [onFail, setOnFail] = useState<"hold" | "reject">("hold");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!editId) return;
    void api<{ study: StudyPrivate; owner: boolean }>(`/api/studies/${editId}`)
      .then(({ study: s, owner }) => {
        if (!owner) throw new Error("Only the project's owner can edit it");
        if (s.funded) {
          router.replace(`/studio/${s.id}`);
          return;
        }
        setKind(s.kind);
        setTitle(s.title);
        setOrg(s.org);
        setSummary(s.summary);
        if (s.questions?.length) setQuestions(s.questions);
        setExternalUrl(s.externalUrl ?? "");
        setOwnCode(s.completionCode ?? "");
        setBrief(s.brief ?? "");
        setDeliverable(s.deliverable === "link" ? "link" : "text");
        setCriteria(s.criteria ?? "");
        setReward(s.reward);
        setPlaces(s.places);
        setMinutes(s.minutes);
        setReviewMode(s.reviewMode);
        setOnFail(s.onFail);
        setLoading(false);
      })
      .catch((e) => setErr((e as Error).message));
  }, [editId, router]);

  // a new project survives a refresh: what's typed is kept in this browser until it's saved
  type Form = {
    step: number;
    kind: StudyKind;
    title: string;
    org: string;
    summary: string;
    questions: Question[];
    externalUrl: string;
    ownCode?: string;
    brief: string;
    deliverable: "text" | "link";
    criteria: string;
    reward: number;
    places: number;
    minutes: number;
    reviewMode: "auto" | "manual";
    onFail: "hold" | "reject";
  };
  const form: Form = { step, kind, title, org, summary, questions, externalUrl, ownCode, brief, deliverable, criteria, reward, places, minutes, reviewMode, onFail };
  const saved = useSaved<Form>(editId ? null : "gigearn.newProject.v1", form, (f) => {
    if (initial && f.kind !== initial) return; // they came here to start a different kind of project
    setKind(f.kind);
    setTitle(f.title);
    setOrg(f.org);
    setSummary(f.summary);
    setQuestions(f.questions);
    setExternalUrl(f.externalUrl);
    setOwnCode(f.ownCode ?? "");
    setBrief(f.brief);
    setDeliverable(f.deliverable);
    setCriteria(f.criteria);
    setReward(f.reward);
    setPlaces(f.places);
    setMinutes(f.minutes);
    setReviewMode(f.reviewMode);
    setOnFail(f.onFail);
    setStep(Math.min(f.step, 3));
  });
  const startOver = () => {
    saved.clear();
    setStep(initial ? 1 : 0);
    setKind(initial ?? "survey");
    setTitle("");
    setOrg("");
    setSummary("");
    setQuestions(TEMPLATE);
    setExternalUrl("");
    setBrief("");
    setDeliverable("text");
    setCriteria("");
    setReward(10);
    setPlaces(50);
    setMinutes(5);
    setReviewMode("auto");
    setOnFail("hold");
    setTried(false);
  };

  const accent = KINDS.find((k) => k.kind === kind)!.accent;
  const subtotal = reward * places;
  const fee = Math.round(subtotal * FEE_RATE * 100) / 100;

  // what still stops this step, in words the researcher can act on
  const problems: string[] = [];
  if (title.trim().length < 4) problems.push("Add a title (at least 4 characters)");
  if (kind === "survey") {
    if (!questions.length) problems.push("Add at least one question");
    questions.forEach((q, i) => {
      if (!q.text.trim()) problems.push(`Question ${i + 1} needs its text`);
      if (hasOptions(q) && q.options.filter((o) => o.trim()).length < 2) problems.push(`Question ${i + 1} needs at least 2 options`);
      if (hasOptions(q) && new Set(q.options.map((o) => o.trim()).filter(Boolean)).size < q.options.filter((o) => o.trim()).length)
        problems.push(`Question ${i + 1} has the same option twice`);
      if (q.type === "single" && q.gold !== undefined && !(q.gold && q.options.includes(q.gold))) problems.push(`Question ${i + 1} (attention check): tick the correct answer`);
    });
  }
  if (kind === "external" && !/^https:\/\/\S+\.\S+/.test(externalUrl.trim())) problems.push("Paste the https:// link to your survey");
  if (kind === "external" && !CODE_OK.test(ownCode.trim())) problems.push(ownCode.trim() ? CODE_HINT : "Add a completion code, or press New code");
  if (kind === "job" && brief.trim().length < 20) problems.push("Describe the task in a few sentences (at least 20 characters)");
  const contentOk = problems.length === 0;
  const [tried, setTried] = useState(false);
  const missing = (bad: boolean) => (tried && bad ? " border-madder/70" : "");

  async function publish() {
    setBusy(true);
    setErr("");
    try {
      const { study } = await api<{ study: StudyPrivate }>(editId ? `/api/studies/${editId}` : "/api/studies", {
        method: editId ? "PUT" : "POST",
        body: { kind, title, org, summary, reward, places, minutes, questions, externalUrl, completionCode: ownCode.trim(), brief, deliverable, criteria, reviewMode, onFail, tag: KINDS.find((k) => k.kind === kind)!.examples.split(" · ")[0] },
      });
      // saved as a draft; its page takes the payment and publishes it once the chain confirms
      saved.clear();
      router.push(`/studio/${study.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const updateQ = (i: number, q: Question) => setQuestions((qs) => qs.map((x, j) => (j === i ? q : x)));

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-28 pt-4 sm:px-6 lg:px-10 lg:pt-6">
        <AppHeader />
        <p className={`mt-16 ${err ? "text-madder" : "text-cream-dim"}`}>{err || "Loading your draft…"}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-28 pt-4 sm:px-6 lg:px-10 lg:pt-6">
      <AppHeader />
      {saved.restored && (
        <p className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-cream/5 px-4 py-2.5 text-sm text-cream/75">
          We kept what you were working on.
          <button onClick={startOver} className="font-semibold text-gold underline-offset-4 hover:underline">
            Start over
          </button>
        </p>
      )}

      <div className="mt-8 lg:mt-12 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-14">
        {/* step rail: each finished step is a woven band */}
        <aside className="mb-8 lg:mb-0">
          <ol className="flex gap-2 lg:sticky lg:top-8 lg:flex-col lg:gap-1">
            {STEPS.map((s, i) => (
              <li key={s} className="flex-1 lg:flex-none">
                <button
                  disabled={i > step || (i > 1 && !contentOk) || (i === 0 && !!editId)}
                  onClick={() => setStep(i)}
                  className="group flex w-full flex-col gap-2 rounded-2xl p-2 text-left transition disabled:cursor-not-allowed lg:flex-row lg:items-center lg:gap-4 lg:p-3 lg:hover:bg-cream/5"
                >
                  <span
                    className="h-1.5 w-full rounded-full transition-all duration-500 lg:h-10 lg:w-2"
                    style={{
                      background:
                        i < step
                          ? `repeating-linear-gradient(0deg, ${accent} 0 6px, rgba(5,5,6,.6) 6px 8px)`
                          : i === step
                            ? accent
                            : "color-mix(in srgb, var(--cream) 12%, transparent)",
                      boxShadow: i === step ? `0 0 18px ${accent}` : "none",
                    }}
                  />
                  <span className={`hidden text-sm font-semibold lg:block ${i === step ? "text-cream" : "text-cream-dim"}`}>
                    <span className="mr-2 font-mono text-xs opacity-60">0{i + 1}</span>
                    {s}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </aside>

        <section key={step} className="rise min-w-0">
          {step === 0 && (
            <>
              <h1 className="font-display text-4xl font-extrabold tracking-tight [font-stretch:85%] sm:text-5xl">What kind of project?</h1>
              <p className="mt-2 text-cream/65">Every project gets its own ID and link, and is paid out over Fiber.</p>
              <div className="mt-8 grid gap-4 md:grid-cols-3">
                {KINDS.map((k) => {
                  const on = kind === k.kind;
                  return (
                    <button
                      key={k.kind}
                      onClick={() => {
                        setKind(k.kind);
                        setReviewMode(k.kind === "job" ? "manual" : "auto");
                        setStep(1);
                      }}
                      className="panel woven flex flex-col rounded-[26px] p-6 text-left transition hover:-translate-y-1"
                      style={{ borderColor: on ? k.accent : undefined }}
                    >
                      <KindArt kind={k.kind} className="h-20 w-28" />
                      <span className="mt-5 font-display text-xl font-extrabold">{k.title}</span>
                      <span className="mt-2 text-sm text-cream/65">{k.line}</span>
                      <span className="mt-4 font-mono text-[10px] uppercase tracking-wider" style={{ color: k.accent }}>
                        {k.examples}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 1 && (
            <div className="max-w-3xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.3em]" style={{ color: accent }}>
                {KINDS.find((k) => k.kind === kind)!.title}
              </p>
              <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight [font-stretch:85%] sm:text-5xl">
                {kind === "job" ? "Describe the task" : "Describe your study"}
              </h1>
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className="mb-2 block text-sm text-cream-dim">Title workers will see</span>
                  <input className={field + missing(title.trim().length < 4)} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === "job" ? "Test our sign-up flow and report one bug" : "How do people pay for streaming?"} />
                </label>
                <label>
                  <span className="mb-2 block text-sm text-cream-dim">Your name or organisation</span>
                  <input className={field} value={org} onChange={(e) => setOrg(e.target.value)} placeholder="University of …" />
                </label>
                <label>
                  <span className="mb-2 block text-sm text-cream-dim">One-line summary</span>
                  <input className={field} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What it's about, in a sentence" />
                </label>
              </div>

              {kind === "survey" && (
                <div className="mt-10">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-2xl font-bold">Questions</h2>
                    <button
                      onClick={() =>
                        setQuestions((qs) => {
                          const n = qs.filter((x) => x.type === "single" && x.gold !== undefined).length;
                          const t = ATTENTION[n % ATTENTION.length] as Extract<Question, { type: "single" }>;
                          return [...qs, { ...t, options: [...t.options], id: `q${qs.length + 1}` }];
                        })
                      }
                      className="rounded-full border border-gold/40 px-4 py-2 text-sm font-semibold text-gold"
                    >
                      + Attention check
                    </button>
                  </div>
                  <ol className="mt-4 space-y-3">
                    {questions.map((q, i) => (
                      <li key={i} className="panel rounded-[22px] p-4 sm:p-5">
                        <div className="flex items-center justify-between gap-3">
                          {q.type === "single" && q.gold !== undefined ? (
                            <span className="font-mono text-xs text-cream-dim">Q{i + 1} · Attention check · tick the right answer</span>
                          ) : (
                            <label className="flex items-center gap-2 font-mono text-xs text-cream-dim">
                              Q{i + 1} ·
                              <select
                                value={q.type}
                                onChange={(e) => updateQ(i, convert(q, e.target.value as Question["type"]))}
                                aria-label={`Question ${i + 1} type`}
                                className="rounded-full border border-cream/15 bg-night px-3 py-1.5 font-sans text-sm text-cream outline-none focus:border-gold/60"
                              >
                                {TYPES.map(([t, label]) => (
                                  <option key={t} value={t}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                          <button onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))} className="text-sm text-cream-dim hover:text-madder" aria-label="Remove question">
                            Remove
                          </button>
                        </div>
                        <input className={`${field} mt-3${missing(!q.text.trim())}`} value={q.text} onChange={(e) => updateQ(i, { ...q, text: e.target.value })} placeholder="Question text" />
                        {hasOptions(q) && (
                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            {q.options.map((o, k) => (
                              <div key={k} className="flex items-center gap-2">
                                <input
                                  className={`${field} py-2.5${missing(!o.trim() && q.options.filter((x) => x.trim()).length < 2)}`}
                                  value={o}
                                  onChange={(e) =>
                                    updateQ(i, {
                                      ...q,
                                      options: q.options.map((x, j) => (j === k ? e.target.value : x)),
                                      // renaming the correct answer keeps it the correct answer
                                        ...(q.type === "single" && q.gold !== undefined && q.gold === o ? { gold: e.target.value } : {}),
                                    })
                                  }
                                  placeholder={`Option ${k + 1}`}
                                />
                                {q.type === "single" && q.gold !== undefined && (
                                  <button
                                    onClick={() => updateQ(i, { ...q, gold: o })}
                                    title="Correct answer"
                                    className={`h-9 w-9 shrink-0 rounded-full border text-sm ${q.gold === o ? "border-kente bg-kente text-ink" : "border-cream/20"}`}
                                  >
                                    ✓
                                  </button>
                                )}
                                {q.options.length > 2 && (
                                  <button
                                    onClick={() =>
                                      updateQ(i, {
                                        ...q,
                                        options: q.options.filter((_, j) => j !== k),
                                        ...(q.type === "single" && q.gold !== undefined && q.gold === o ? { gold: "" } : {}),
                                      })
                                    }
                                    title="Remove this option"
                                    aria-label={`Remove option ${k + 1}`}
                                    className="h-9 w-9 shrink-0 rounded-full border border-cream/20 text-cream-dim hover:border-madder/60 hover:text-madder"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            ))}
                            <button onClick={() => updateQ(i, { ...q, options: [...q.options, ""] })} className="rounded-2xl border border-dashed border-cream/20 py-2.5 text-sm text-cream-dim">
                              + Option
                            </button>
                          </div>
                        )}
                        {q.type === "scale" && (
                          <div className="mt-3 grid gap-2 sm:grid-cols-[auto_1fr_1fr]">
                            <select
                              value={q.points === 10 ? 10 : 5}
                              onChange={(e) => updateQ(i, { ...q, points: Number(e.target.value) === 10 ? 10 : 5 })}
                              aria-label="Scale range"
                              className={`${field} py-2.5`}
                            >
                              <option value={5}>1 to 5</option>
                              <option value={10}>1 to 10</option>
                            </select>
                            <input className={`${field} py-2.5`} value={q.min} onChange={(e) => updateQ(i, { ...q, min: e.target.value })} placeholder="1 means…" />
                            <input className={`${field} py-2.5`} value={q.max} onChange={(e) => updateQ(i, { ...q, max: e.target.value })} placeholder={`${q.points === 10 ? 10 : 5} means…`} />
                          </div>
                        )}
                        {(q.type === "short" || q.type === "text") && (
                          <p className="mt-2 text-xs text-cream-dim">{q.type === "short" ? "Workers type one line." : "Workers write a few sentences; the AI check reads these."}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {TYPES.map(([t, label]) => (
                      <button
                        key={t}
                        onClick={() => setQuestions((qs) => [...qs, convert({ id: `q${qs.length + 1}`, type: "text", text: "" }, t)])}
                        className="rounded-full bg-cream/8 px-4 py-2 text-sm font-semibold hover:bg-cream/12"
                      >
                        + {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {kind === "external" && (
                <div className="mt-10 space-y-5">
                  <label className="block">
                    <span className="mb-2 block text-sm text-cream-dim">Survey link (Google Forms, Typeform, Qualtrics, SurveyMonkey…)</span>
                    <input className={field} value={externalUrl} onChange={(e) => setExternalUrl(e.target.value)} placeholder="https://forms.gle/…" />
                  </label>
                  <div className="panel woven rounded-[22px] p-5">
                    <label htmlFor="completion-code" className="font-display text-base font-bold text-cream">
                      Your completion code
                    </label>
                    <p className="mt-1 text-sm text-cream-dim">
                      We made one for you. <b className="text-cream">Put it on the last page of your form</b>, so workers know what to paste
                      back here when they finish. Already show a code there? Type yours instead.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <input
                        id="completion-code"
                        className={`${field} min-w-0 flex-1 font-mono text-lg font-bold tracking-[0.15em] text-gold`}
                        value={ownCode}
                        onChange={(e) => setOwnCode(e.target.value.toUpperCase().slice(0, 40))}
                        placeholder="K7M2-QX9P"
                      />
                      <button type="button" onClick={() => copy("code", ownCode.trim())} className="rounded-full border border-cream/15 px-4 text-sm font-semibold hover:border-gold/60">
                        {copied === "code" ? "Copied" : "Copy"}
                      </button>
                      <button type="button" onClick={() => setOwnCode(newCode())} className="rounded-full border border-cream/15 px-4 text-sm font-semibold hover:border-gold/60">
                        New code
                      </button>
                    </div>
                    {ownCode.trim() && (
                      <div className="mt-4 rounded-2xl bg-cream/5 p-4 text-sm">
                        <p className="text-cream-dim">Paste this as your form&apos;s closing message:</p>
                        <p className="mt-2 font-medium text-cream">&ldquo;{confirmationText(ownCode.trim())}&rdquo;</p>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-cream-dim">Google Forms: Settings → Presentation → Confirmation message.</span>
                          <button type="button" onClick={() => copy("msg", confirmationText(ownCode.trim()))} className="rounded-full bg-gold px-4 py-1.5 text-xs font-semibold text-ink">
                            {copied === "msg" ? "Copied" : "Copy message"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="panel rounded-[22px] p-5 text-sm leading-relaxed text-cream/80">
                    <p className="font-display text-base font-bold text-cream">How it works</p>
                    <ol className="mt-3 space-y-2">
                      <li>
                        1. Each worker opens your link with their GigEarn ID added, e.g.{" "}
                        <code className="break-all rounded bg-cream/8 px-1.5 py-0.5 font-mono text-xs text-gold">
                          {(externalUrl.trim() || "https://forms.gle/…") + (externalUrl.includes("?") ? "&" : "?")}gigearn_id=W-4F2Q9
                        </code>
                        , so you can match responses.
                      </li>
                      <li>
                        2.{" "}
                        Your form&apos;s last page shows the code <b>{ownCode.trim() || "above"}</b>, and the worker pastes it on GigEarn.
                      </li>
                      <li>3. The worker enters the code on GigEarn. If it matches and they spent a real amount of time, they&apos;re paid instantly.</li>
                    </ol>
                  </div>
                </div>
              )}

              {kind === "job" && (
                <div className="mt-10 space-y-5">
                  <label className="block">
                    <span className="mb-2 block text-sm text-cream-dim">Instructions (steps, links, anything the worker needs)</span>
                    <textarea className={`${field} min-h-40 resize-y`} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder={"1. Open https://…\n2. Create an account\n3. …"} />
                  </label>
                  <div>
                    <span className="mb-2 block text-sm text-cream-dim">What should the worker submit as proof?</span>
                    <div className="grid grid-cols-2 gap-2 sm:max-w-md">
                      {(["text", "link"] as const).map((d) => (
                        <button
                          key={d}
                          onClick={() => setDeliverable(d)}
                          className="rounded-2xl border px-4 py-3 font-semibold transition"
                          style={{ borderColor: deliverable === d ? accent : "color-mix(in srgb, var(--cream) 12%, transparent)", background: deliverable === d ? `${accent}1a` : "transparent" }}
                        >
                          {d === "text" ? "Written answer" : "A link"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="block">
                    <span className="mb-2 block text-sm text-cream-dim">What makes a submission acceptable? (shown to workers)</span>
                    <textarea className={`${field} min-h-24 resize-y`} value={criteria} onChange={(e) => setCriteria(e.target.value)} placeholder="Mentions a specific screen and a concrete problem." />
                  </label>
                </div>
              )}

              <Nav
                back={() => setStep(0)}
                next={() => {
                  setTried(true);
                  if (contentOk) setStep(2);
                }}
                problems={tried ? problems : []}
              />
            </div>
          )}

          {step === 2 && (
            <div className="max-w-3xl">
              <h1 className="font-display text-4xl font-extrabold tracking-tight [font-stretch:85%] sm:text-5xl">People & pay</h1>
              <div className="mt-8 grid gap-4 sm:grid-cols-3">
                <Num label="Reward per person" suffix="CKB" value={reward} set={setReward} min={1} max={500} />
                <Num label="Places" suffix="people" value={places} set={setPlaces} min={1} max={5000} />
                <Num label="Estimated time" suffix="min" value={minutes} set={setMinutes} min={1} max={240} />
              </div>
              <p className="mt-3 text-sm text-cream-dim">
                ≈ {((reward / Math.max(1, minutes)) * 60).toFixed(0)} CKB per hour for workers. Fair pay gets you faster, better answers.
              </p>
              {kind !== "job" && (
                <div className="mt-8">
                  <span className="mb-2 block text-sm text-cream-dim">When a submission passes every check…</span>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(
                      [
                        ["auto", "Pay instantly", "Flagged ones still come to you"],
                        ["manual", "I review each one", "Workers are paid when you approve"],
                      ] as const
                    ).map(([m, h, d]) => (
                      <button
                        key={m}
                        onClick={() => setReviewMode(m)}
                        className="rounded-2xl border p-4 text-left transition"
                        style={{ borderColor: reviewMode === m ? accent : "color-mix(in srgb, var(--cream) 12%, transparent)", background: reviewMode === m ? `${accent}14` : "transparent" }}
                      >
                        <span className="block font-semibold">{h}</span>
                        <span className="text-sm text-cream-dim">{d}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="mt-8">
                <span className="mb-2 block text-sm text-cream-dim">When a submission fails a check…</span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ["hold", "Hold the payment for me", "You see why it failed, then release or reject"],
                      ["reject", "Reject it automatically", "The worker is told why straight away"],
                    ] as const
                  ).map(([m, h, d]) => (
                    <button
                      key={m}
                      onClick={() => setOnFail(m)}
                      className="rounded-2xl border p-4 text-left transition"
                      style={{ borderColor: onFail === m ? accent : "color-mix(in srgb, var(--cream) 12%, transparent)", background: onFail === m ? `${accent}14` : "transparent" }}
                    >
                      <span className="block font-semibold">{h}</span>
                      <span className="text-sm text-cream-dim">{d}</span>
                    </button>
                  ))}
                </div>
              </div>
              <Nav back={() => setStep(1)} next={() => setStep(3)} ok={reward > 0 && places > 0 && minutes > 0} />
            </div>
          )}

          {step === 3 && (
            <div className="grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div>
                <h1 className="font-display text-4xl font-extrabold tracking-tight [font-stretch:85%] sm:text-5xl">Review & fund</h1>
                <div className="panel woven mt-8 rounded-[26px] p-6">
                  <p className="font-mono text-[10px] uppercase tracking-[0.22em]" style={{ color: accent }}>
                    {KINDS.find((k) => k.kind === kind)!.title}
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold">{title}</h2>
                  <p className="mt-1 text-cream-dim">{org || "Independent researcher"}</p>
                  <dl className="mt-5 grid grid-cols-3 gap-3 text-sm">
                    <Stat k="Reward" v={`${reward} CKB`} />
                    <Stat k="Places" v={String(places)} />
                    <Stat k="Time" v={`~${minutes} min`} />
                  </dl>
                  <p className="mt-5 text-sm text-cream/70">
                    {kind === "survey" && `${questions.length} questions${questions.some((q) => q.type === "single" && q.gold) ? ", including an attention check" : ""}.`}
                    {kind === "external" && "Workers open your link and return with your completion code."}
                    {kind === "job" && `Workers submit ${deliverable === "link" ? "a link" : "a written answer"}; you approve each one.`}
                  </p>
                </div>
              </div>
              <div className="panel woven h-fit rounded-[26px] p-6 lg:mt-[4.5rem]">
                <p className="font-display text-lg font-bold">Budget</p>
                <dl className="mt-4 space-y-2 text-sm">
                  <Row k={`${places} × ${reward} CKB`} v={subtotal} />
                  <Row k={`Platform fee (${FEE_RATE * 100}%)`} v={fee} />
                  <div className="stitch my-3 h-px" />
                  <Row k="Total" v={subtotal + fee} strong />
                </dl>
                <p className="mt-4 text-xs leading-relaxed text-cream-dim">
                  You pay once, on CKB Testnet, with JoyID or any CKB wallet. Workers are paid from this budget over Fiber, only for submissions that pass. Anything unused comes back to you.
                </p>
                {err && <p className="mt-3 text-sm text-madder">{err}</p>}
                <button
                  disabled={busy}
                  onClick={publish}
                  className="mt-5 w-full rounded-full bg-gold py-4 font-display text-lg font-extrabold text-ink disabled:opacity-50"
                >
                  {busy ? "Saving…" : editId ? "Save changes" : "Continue to payment"}
                </button>
                <button onClick={() => setStep(2)} className="mt-3 w-full text-sm text-cream-dim">
                  ← Back
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function Nav({ back, next, ok = true, problems = [] }: { back: () => void; next: () => void; ok?: boolean; problems?: string[] }) {
  return (
    <div className="mt-10">
      {problems.length > 0 && (
        <div role="alert" className="mb-4 rounded-2xl border border-madder/40 bg-madder/10 p-4 text-sm">
          <p className="font-semibold text-madder">Before you continue:</p>
          <ul className="mt-2 space-y-1 text-cream/85">
            {problems.map((p) => (
              <li key={p}>• {p}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex gap-3">
        <button onClick={back} className="rounded-full border border-cream/20 px-6 py-3.5 font-semibold">
          Back
        </button>
        <button disabled={!ok} onClick={next} className="rounded-full bg-gold px-8 py-3.5 font-bold text-ink transition disabled:opacity-30">
          Continue
        </button>
      </div>
    </div>
  );
}

function Num({ label, suffix, value, set, min, max }: { label: string; suffix: string; value: number; set: (n: number) => void; min: number; max: number }) {
  // what's in the box while typing; it can be empty, and settles to a valid number on blur
  const [text, setText] = useState(String(value));
  const [typing, setTyping] = useState(false);
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  const step = (d: number) => {
    const n = clamp(value + d);
    set(n);
    setText(String(n));
  };
  return (
    <div className="panel rounded-[22px] p-4">
      <label htmlFor={`num-${label}`} className="text-sm text-cream-dim">
        {label}
      </label>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" onClick={() => step(-1)} aria-label={`Less ${label}`} className="grid size-9 shrink-0 place-items-center rounded-full border border-cream/15 text-lg text-cream/80 hover:border-gold hover:text-gold">
          −
        </button>
        <input
          id={`num-${label}`}
          type="text"
          inputMode="numeric"
          value={typing ? text : String(value)}
          onFocus={(e) => {
            setTyping(true);
            setText(String(value));
            e.target.select();
          }}
          onChange={(e) => {
            const t = e.target.value.replace(/[^\d]/g, "");
            setText(t);
            if (t) set(clamp(Number(t)));
          }}
          onBlur={() => setTyping(false)}
          className="w-full min-w-0 rounded-xl border border-cream/15 bg-ink/40 px-3 py-1 text-center font-display text-3xl font-extrabold tabular outline-none focus:border-gold"
        />
        <button type="button" onClick={() => step(1)} aria-label={`More ${label}`} className="grid size-9 shrink-0 place-items-center rounded-full border border-cream/15 text-lg text-cream/80 hover:border-gold hover:text-gold">
          +
        </button>
      </div>
      <p className="mt-2 text-center text-xs text-cream-dim">{suffix}</p>
    </div>
  );
}

const Stat = ({ k, v }: { k: string; v: string }) => (
  <div className="rounded-2xl bg-cream/5 p-3">
    <dt className="text-xs text-cream-dim">{k}</dt>
    <dd className="mt-1 font-display text-lg font-bold">{v}</dd>
  </div>
);

const Row = ({ k, v, strong }: { k: string; v: number; strong?: boolean }) => (
  <div className={`flex justify-between ${strong ? "font-display text-xl font-extrabold text-cream" : "text-cream/75"}`}>
    <dt>{k}</dt>
    <dd className="tabular">{Number.isInteger(v) ? v : v.toFixed(2)} CKB</dd>
  </div>
);
