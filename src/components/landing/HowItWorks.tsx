"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Side = "workers" | "researchers";

const STEPS: Record<Side, { title: string; body: string }[]> = {
  workers: [
    { title: "Open GigEarn", body: "No sign-up form. Your account lives in your browser." },
    { title: "Pick a project", body: "From the list, or paste a project ID like GE-7K3Q9 someone shared." },
    { title: "Do the work", body: "Answer a survey, finish an outside form and paste its code, or submit proof for a task." },
    { title: "Checks run", body: "Timing, attention, effort and trust. If something fails, you see why." },
    { title: "Get paid", body: "CKB arrives over Fiber in seconds. No minimum, no 30-day hold." },
  ],
  researchers: [
    { title: "Choose a type", body: "Build a survey here, link your Google Form or Typeform, or post a task." },
    { title: "Set the reward", body: "Pick the pay, the number of places and the time it takes. Fund it once." },
    { title: "Share the ID", body: "Every project gets an ID and a link. Workers find it in their feed too." },
    { title: "Review", body: "Checks run on every submission. Flagged ones and tasks wait for you." },
    { title: "Pay for good work", body: "Approving pays the worker instantly. Export your results as CSV." },
  ],
};

const VERTICAL_STRIPE =
  "repeating-linear-gradient(180deg, var(--gold) 0 14px, #050506 14px 16px, var(--green) 16px 22px, #050506 22px 24px, var(--madder) 24px 30px, #050506 30px 32px, var(--cream) 32px 34px, #050506 34px 36px)";

const ACCENT: Record<Side, string> = { workers: "var(--gold)", researchers: "var(--sky)" };

/** "How it works": a switch between the two sides, with steps joined by a woven connector. */
export default function HowItWorks() {
  const [side, setSide] = useState<Side>("workers");
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const steps = STEPS[side];
  const accent = ACCENT[side];

  // walk through the steps on a loop until someone picks one
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setActive((a) => (a + 1) % steps.length), 2600);
    return () => clearInterval(id);
  }, [paused, steps.length]);

  const pick = (s: Side) => {
    setSide(s);
    setActive(0);
    setPaused(false);
  };
  const progress = (active / (steps.length - 1)) * 100;

  return (
    <div id="how">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim">How it works</p>
          <h2 className="mt-2 font-display text-4xl font-extrabold leading-none tracking-tight [font-stretch:85%] sm:text-5xl">
            Five steps, <span className="font-serif font-normal italic" style={{ color: accent }}>one thread.</span>
          </h2>
        </div>

        <div role="tablist" className="relative grid w-full grid-cols-2 rounded-full border border-cream/10 bg-night/80 p-1 md:w-auto">
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)]"
            style={{ background: accent, transform: side === "researchers" ? "translateX(100%)" : "none" }}
          />
          {(["workers", "researchers"] as Side[]).map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={side === s}
              onClick={() => pick(s)}
              className={`relative z-10 rounded-full px-6 py-2.5 text-sm font-bold transition-colors ${side === s ? "text-ink" : "text-cream/70 hover:text-cream"}`}
            >
              For {s}
            </button>
          ))}
        </div>
      </div>

      <ol key={side} className="relative mt-12 grid gap-0 md:grid-cols-5 md:gap-4" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        {/* the connector (desktop): a bare thread, with the woven stripe filling it up to the active step */}
        <div aria-hidden className="absolute left-[10%] right-[10%] top-[23px] hidden h-[3px] rounded-full bg-cream/10 md:block">
          <div className="strip absolute inset-y-0 left-0 rounded-full transition-all duration-700 ease-out" style={{ width: `${progress}%` }} />
        </div>

        {steps.map((s, i) => {
          const done = i < active;
          const on = i === active;
          return (
            <li key={s.title} className="rise relative flex gap-5 pb-10 last:pb-0 md:flex-col md:items-center md:gap-0 md:pb-0 md:text-center" style={{ animationDelay: `${i * 0.06}s` }}>
              {/* the connector (phone): one segment down to the next step */}
              {i < steps.length - 1 && (
                <span aria-hidden className="absolute bottom-0 left-[22.5px] top-12 w-[3px] overflow-hidden bg-cream/10 md:hidden">
                  <span className="absolute inset-x-0 top-0 transition-all duration-700 ease-out" style={{ height: done ? "100%" : "0%", background: VERTICAL_STRIPE }} />
                </span>
              )}
              <button
                onClick={() => {
                  setActive(i);
                  setPaused(true);
                }}
                aria-label={`Step ${i + 1}: ${s.title}`}
                className="relative z-10 grid size-12 shrink-0 place-items-center rounded-full border-2 font-mono text-sm font-bold transition-all duration-500"
                style={{
                  borderColor: on || done ? accent : "rgba(244,234,213,0.15)",
                  background: on ? accent : "#0c0c0f",
                  color: on ? "#050506" : done ? accent : "rgba(244,234,213,0.6)",
                  boxShadow: on ? `0 0 0 6px color-mix(in srgb, ${accent} 18%, transparent), 0 0 40px -6px ${accent}` : "none",
                }}
              >
                {done ? "✓" : String(i + 1).padStart(2, "0")}
              </button>
              <div className={`pt-1.5 transition-opacity duration-500 md:mt-5 md:pt-0 ${on ? "opacity-100" : "opacity-55"}`}>
                <h3 className="font-display text-lg font-bold">{s.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-cream/70 md:mx-auto md:max-w-[15rem]">{s.body}</p>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="mt-12 flex justify-center md:justify-start">
        <Link
          href={side === "workers" ? "/work" : "/studio"}
          className="inline-flex items-center gap-2 rounded-full px-6 py-3 font-bold text-ink transition hover:gap-4"
          style={{ background: accent }}
        >
          {side === "workers" ? "Start earning" : "Start a project"} <span aria-hidden>→</span>
        </Link>
      </div>
    </div>
  );
}
