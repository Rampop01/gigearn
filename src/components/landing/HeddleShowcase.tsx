"use client";

import { useEffect, useState } from "react";
import Heddles, { type HeddleStep } from "@/components/loom/Heddles";

const SCRIPT: { label: string; detail: string }[] = [
  { label: "Rules", detail: "4m 12s" },
  { label: "Gold", detail: "2/2 correct" },
  { label: "AI", detail: "score 86" },
  { label: "Trust", detail: "trusted" },
];

/** Auto-playing demo of one answer passing the four checks, then being paid. */
export default function HeddleShowcase() {
  const [t, setT] = useState(0); // 0..12 loop ticks
  useEffect(() => {
    const id = setInterval(() => setT((n) => (n + 1) % 13), 700);
    return () => clearInterval(id);
  }, []);
  const stage = Math.min(4, Math.floor(t / 2)); // heddles passed
  const steps: HeddleStep[] = SCRIPT.map((s, i) => ({
    key: s.label,
    label: s.label,
    detail: i < stage ? s.detail : undefined,
    status: i < stage ? "pass" : i === stage && t % 2 === 1 ? "running" : "idle",
  }));
  const paid = t >= 9;

  return (
    <div className="panel woven rounded-[28px] p-5 sm:p-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim">Four checks, in seconds</p>
          <h3 className="mt-2 max-w-lg font-display text-3xl font-extrabold leading-none tracking-tight [font-stretch:85%] sm:text-5xl">
            Every answer is checked. <span className="font-serif font-normal italic text-gold">Only real ones get paid.</span>
          </h3>
        </div>
        <div
          className={`flex items-baseline gap-2 rounded-2xl px-4 py-3 transition-all duration-500 ${
            paid ? "bg-kente/15 opacity-100" : "opacity-30"
          }`}
        >
          <span className="font-display text-3xl font-extrabold text-kente tabular">+12 CKB</span>
          <span className="font-mono text-xs text-cream-dim">paid in 0.84s</span>
        </div>
      </div>
      <div className="mt-6 pb-10">
        <Heddles steps={steps} progress={paid ? 5 : stage + (t % 2) * 0.5} />
      </div>
      <p className="max-w-2xl text-sm leading-relaxed text-cream/65">
        Rule checks catch speed-runs and straight-lining. Hidden gold questions catch guessing. AI reads written
        answers for effort and copy-paste. Your trust level decides how much is paid instantly. If an answer is held
        or rejected, you always see why.
      </p>
    </div>
  );
}
