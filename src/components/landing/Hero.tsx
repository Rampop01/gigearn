"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import LoomCanvas from "@/components/loom/LoomCanvas";
import { Logo } from "@/components/brand/Logo";
import ThemeToggle from "@/components/app/ThemeToggle";

// Sample lines for the hero ticker (clearly marked as samples in the UI).
const SAMPLE = [
  { who: "Student, Manila", amt: "12 CKB", s: "0.84" },
  { who: "Designer, São Paulo", amt: "20 CKB", s: "1.02" },
  { who: "Nurse, Lagos", amt: "8 CKB", s: "0.71" },
  { who: "Graduate, Dhaka", amt: "15 CKB", s: "0.93" },
  { who: "Freelancer, Mexico City", amt: "10 CKB", s: "0.88" },
];

export default function Hero() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((n) => (n + 1) % SAMPLE.length), 2600);
    return () => clearInterval(id);
  }, []);
  const row = SAMPLE[i];

  return (
    <section className="relative h-[100svh] min-h-[640px] w-full overflow-hidden">
      <LoomCanvas className="absolute inset-0 h-full w-full" fell={0.78} rowMs={850} />

      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 pt-5 sm:px-8">
        <Logo />
        <nav className="flex items-center gap-1 text-sm">
          <a href="#how" className="hidden rounded-full px-4 py-2 text-cream-dim hover:text-cream md:inline-block">
            How it works
          </a>
          <Link href="/studio" className="hidden rounded-full px-4 py-2 text-cream-dim hover:text-cream sm:inline-block">
            Post a project
          </Link>
          <Link href="/try" className="mr-1 rounded-full border border-gold/50 px-4 py-2 font-semibold text-gold transition hover:bg-gold/10">
            Try it
          </Link>
          <span className="mr-2 hidden rounded-full border border-cream/15 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-gold sm:inline-block">
            Testnet
          </span>
          <ThemeToggle className="mr-2" />
          <Link
            href="/work"
            className="rounded-full bg-gold px-4 py-2 font-semibold text-ink transition hover:bg-gold-hot"
          >
            Start earning
          </Link>
        </nav>
      </header>

      <div className="relative z-10 mx-auto max-w-7xl px-5 pt-[6vh] sm:px-8 sm:pt-[8vh]">
        <p className="rise font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim" style={{ animationDelay: "0.1s" }}>
          Surveys · App testing · Data tasks
        </p>
        <h1 className="mt-4 font-display font-extrabold leading-[0.88] tracking-[-0.04em] [font-stretch:85%]">
          <span className="rise block text-[15vw] sm:text-[8.6vw] lg:text-[7.4rem]" style={{ animationDelay: "0.2s" }}>
            Small jobs. Real people.
          </span>
          <span
            className="rise block font-serif text-[16vw] font-normal italic tracking-[-0.02em] sm:text-[9vw] lg:text-[8rem]"
            style={{ animationDelay: "0.35s" }}
          >
            <span className="text-thread">Paid instantly.</span>
          </span>
        </h1>
        <p
          className="rise mt-6 max-w-md text-base leading-relaxed text-cream/85 [text-shadow:0_1px_12px_var(--indigo-950)] sm:text-lg"
          style={{ animationDelay: "0.5s" }}
        >
          Answer surveys, test apps, label data. Every piece of work is checked, and the moment it passes, the
          money travels to you over Fiber. No minimum payout. No 30-day wait.
        </p>
        <div className="rise mt-8 flex flex-wrap items-center gap-3" style={{ animationDelay: "0.65s" }}>
          <Link
            href="/work"
            className="group relative overflow-hidden rounded-full bg-gold px-6 py-3.5 font-bold text-ink"
          >
            <span className="relative z-10">Start earning →</span>
            <span className="absolute inset-y-0 left-0 w-1/3 bg-white/40 blur-md [animation:shuttle_1.6s_linear_infinite]" />
          </Link>
          <Link
            href="/studio"
            className="rounded-full border border-cream/25 bg-ink/60 px-6 py-3.5 font-semibold text-cream backdrop-blur-md transition hover:border-cream/60"
          >
            Post a project
          </Link>
        </div>
      </div>

      {/* live-style payout ticker */}
      <div className="absolute inset-x-0 bottom-6 z-10 flex justify-center px-5">
        <div className="panel flex items-center gap-3 rounded-full py-2 pl-2 pr-5 text-sm backdrop-blur-md">
          <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-kente/20">
            <span className="absolute inset-0 rounded-full bg-kente/40 [animation:pulse-ring_1.6s_ease-out_infinite]" />
            <span className="h-2.5 w-2.5 rounded-full bg-kente" />
          </span>
          <span key={i} className="rise flex items-baseline gap-2 whitespace-nowrap">
            <span className="text-cream/70">{row.who}</span>
            <span className="font-bold text-gold">+{row.amt}</span>
            <span className="font-mono text-xs text-cream-dim">paid in {row.s}s</span>
          </span>
          <span className="ml-1 rounded bg-cream/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-cream-dim">
            sample
          </span>
        </div>
      </div>
    </section>
  );
}
