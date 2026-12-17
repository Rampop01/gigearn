import Link from "next/link";
import Hero from "@/components/landing/Hero";
import HeddleShowcase from "@/components/landing/HeddleShowcase";
import HowItWorks from "@/components/landing/HowItWorks";
import { Logo } from "@/components/brand/Logo";

export default function Home() {
  return (
    <main className="flex-1">
      <Hero />

      <section className="mx-auto max-w-7xl scroll-mt-8 px-5 pt-24 sm:px-8">
        <HowItWorks />
      </section>

      <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <HeddleShowcase />
      </section>

      {/* the comparison: the reason Fiber matters */}
      <section className="mx-auto grid max-w-7xl gap-5 px-5 pb-24 sm:px-8 md:grid-cols-2">
        <div className="panel woven rounded-[28px] p-7 sm:p-10">
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-madder">The old way</p>
          <div className="mt-4 font-display text-6xl font-extrabold tracking-tight text-cream/35 line-through decoration-madder decoration-4 [font-stretch:80%] sm:text-7xl">
            30 days
          </div>
          <ul className="mt-6 space-y-3 text-cream/70">
            <li>· Payouts only after you reach a $10 minimum</li>
            <li>· Cut by fees and currency conversion</li>
            <li>· Rejected without a reason</li>
          </ul>
        </div>
        <div className="panel woven rounded-[28px] p-7 sm:p-10">
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-kente">GigEarn on Fiber</p>
          <div className="mt-4 font-display text-6xl font-extrabold tracking-tight [font-stretch:80%] sm:text-7xl">
            <span className="text-thread">0.8 seconds</span>
          </div>
          <ul className="mt-6 space-y-3 text-cream/80">
            <li>· Paid for every approved answer, however small</li>
            <li>· Payment channels make each payout cost almost nothing</li>
            <li>· Every decision comes with its reason</li>
          </ul>
        </div>
      </section>

      {/* two sides */}
      <section className="mx-auto max-w-7xl px-5 pb-28 sm:px-8">
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
          <Link href="/work" className="group panel woven rounded-[28px] p-7 sm:p-10">
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-gold">For workers</p>
            <h3 className="mt-3 font-display text-4xl font-extrabold leading-[0.95] tracking-tight [font-stretch:85%] sm:text-5xl">
              Your earnings,
              <br />
              <span className="font-serif font-normal italic">woven into cloth.</span>
            </h3>
            <p className="mt-4 max-w-md text-cream/70">
              Every payout adds a coloured stripe to your earnings, in the colour of the project you did. Tap any
              stripe to see its receipt.
            </p>
            <span className="mt-8 inline-flex items-center gap-2 font-semibold text-gold transition group-hover:gap-4">
              Start earning <span aria-hidden>→</span>
            </span>
          </Link>
          <Link href="/studio" className="group panel woven rounded-[28px] p-7 sm:p-10">
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-gold">For teams and researchers</p>
            <h3 className="mt-3 font-display text-4xl font-extrabold leading-[0.95] tracking-tight [font-stretch:85%] sm:text-5xl">
              Real people.
              <br />
              <span className="font-serif font-normal italic">Clean data.</span>
            </h3>
            <p className="mt-4 max-w-md text-cream/70">
              Build a survey, link the form you already have, or post a task. Fund it once, and pay only for work
              that passes.
            </p>
            <span className="mt-8 inline-flex items-center gap-2 font-semibold text-gold transition group-hover:gap-4">
              Post a project <span aria-hidden>→</span>
            </span>
          </Link>
        </div>
      </section>

      <footer className="relative">
        <div className="strip h-2 w-full" />
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-cream-dim sm:px-8">
          <Logo />
          <span>Runs on CKB Testnet over Fiber Network. Test money only.</span>
        </div>
      </footer>
    </main>
  );
}
