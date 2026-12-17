"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import AppHeader from "@/components/app/AppHeader";
import Cloth from "@/components/loom/Cloth";
import { api, effectiveUid, fmtCkb, participantCode } from "@/lib/client";
import { useMedia } from "@/lib/useMedia";
import { useWallet } from "@/lib/wallet/WalletProvider";
import WalletChip from "./WalletChip";
import CashOut from "./CashOut";
import ShowMore, { usePaged } from "@/components/app/ShowMore";
import { FOOTER_DYES } from "@/lib/weave";
import { KIND_LABEL, type Payout, type Study, type Submission } from "@/lib/types";

type Mine = Submission & { studyTitle: string; dye: string; reward: number };

function useCountUp(target: number, ms = 1100) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const s = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - s) / ms);
      setV(target * (1 - Math.pow(1 - k, 4)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** A tiny woven swatch used as each project's colour tab. */
// a faint example cloth shown before the first payout
const GHOST = [...FOOTER_DYES, ...FOOTER_DYES, ...FOOTER_DYES, ...FOOTER_DYES].map((dye, i) => ({ id: `g${i}`, amount: 10, dye }));

export default function WorkHome() {
  const router = useRouter();
  const desktop = useMedia("(min-width: 1024px)");
  const [studies, setStudies] = useState<Study[] | null>(null);
  const [loaded, setLoaded] = useState<Payout[]>([]);
  const wallet = useWallet();
  // the wallet reports fresh payouts every few seconds; before its first report use what we loaded
  const all = wallet?.payouts ?? loaded;
  const payouts = useMemo(() => all.filter((p) => p.status === "succeeded"), [all]);
  const onTheWay = all.filter((p) => p.status === "queued" || p.status === "sent");
  const [mine, setMine] = useState<Mine[]>([]);
  const [open, setOpen] = useState<Payout | null>(null);
  const [code, setCode] = useState("");
  const [myId, setMyId] = useState("");
  const [weaveId] = useState<string | null>(() => (typeof window === "undefined" ? null : sessionStorage.getItem("gigearn.justWoven")));

  useEffect(() => {
    sessionStorage.removeItem("gigearn.justWoven");
    void Promise.all([api<{ studies: Study[] }>("/api/studies"), api<{ payouts: Payout[]; submissions: Mine[] }>("/api/me")]).then(([a, b]) => {
      setStudies(a.studies);
      setLoaded(b.payouts);
      setMine(b.submissions);
      setMyId(participantCode(effectiveUid()));
    });
  }, []);

  const done = useMemo(() => new Set(mine.map((m) => m.studyId)), [mine]);
  const available = (studies ?? []).filter((s) => !done.has(s.id) && s.filled < s.places);
  const waiting = mine.filter((m) => m.status === "review");
  const jobs = usePaged(available, 8);
  const paid = usePaged(all, 8);
  const total = payouts.reduce((s, p) => s + p.amount, 0);
  const shown = useCountUp(total);
  const avg = payouts.length ? payouts.reduce((s, p) => s + (p.seconds ?? 0), 0) / payouts.length : 0;
  const trusted = payouts.length >= 3;

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-4 pb-24 pt-4 sm:max-w-2xl sm:px-6 lg:max-w-7xl lg:px-10 lg:pt-6">
      <AppHeader />

      {/* banner: the worker's cloth runs full width, with earnings and the project ID on top of it */}
      <section data-theme="dark" className="rise panel woven relative mt-6 overflow-hidden rounded-[28px] lg:mt-8">
        <div className={`absolute inset-x-0 bottom-0 top-1.5 ${payouts.length ? "" : "opacity-45"}`}>
          <Cloth
            payouts={payouts.length ? payouts.map((p) => ({ id: p.id, amount: p.amount, dye: p.dye ?? "#f5b700" })) : GHOST}
            weaveId={weaveId}
            height={desktop ? 380 : 460}
            scale={desktop ? 1.3 : 1}
            vignette={false}
            onSelect={(c) => setOpen(payouts.find((x) => x.id === c.id) ?? null)}
          />
        </div>
        {/* scrim so the copy reads over the cloth */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink/90 via-ink/60 to-ink/10" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/55 via-transparent to-transparent" />

        <div className="pointer-events-none relative flex min-h-[360px] flex-col justify-between gap-8 p-6 sm:p-8 lg:min-h-[340px] lg:p-10">
          <div className="flex items-start justify-between gap-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim">You&apos;ve earned</p>
            <p className="max-w-[16rem] rounded-2xl bg-ink/75 px-3.5 py-2 text-right text-xs leading-snug text-cream/90 backdrop-blur-md sm:max-w-none sm:rounded-full">
              <span className="font-display text-sm font-bold text-cream">Your cloth</span>
              <span> · {payouts.length ? "each stripe is a payout, tap one for its receipt" : "every payout adds a stripe"}</span>
            </p>
          </div>

          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex items-end gap-3">
                <span className="font-display text-8xl font-extrabold leading-[0.8] tracking-[-0.05em] tabular [font-stretch:80%] lg:text-9xl">
                  {fmtCkb(Math.round(shown * 100) / 100)}
                </span>
                <span className="pb-1 font-display text-2xl font-bold text-gold lg:text-3xl">CKB</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                <span className={`rounded-full px-3 py-1.5 font-semibold backdrop-blur ${trusted ? "bg-kente/20 text-kente" : "bg-gold/20 text-gold"}`}>
                  ● {trusted ? "Trusted" : "New worker"} · {payouts.length} approved
                </span>
                {myId && (
                  <span className="rounded-full bg-ink/60 px-3 py-1.5 text-cream/80 backdrop-blur" title="Your worker ID. Researchers see this ID, never your name or wallet.">
                    ID <b className="font-mono text-cream">{myId}</b>
                  </span>
                )}
                {payouts.length > 0 && (
                  <span className="rounded-full bg-ink/60 px-3 py-1.5 text-cream/80 backdrop-blur">
                    avg payout <b className="font-mono text-cream">{avg.toFixed(2)}s</b>
                  </span>
                )}
                <WalletChip />
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const id = code.trim().toUpperCase().replace(/^(GE)?-?/, "GE-");
                if (/^GE-[0-9A-Z]{5}$/.test(id)) router.push(`/work/task/${id}`);
              }}
              className="pointer-events-auto flex w-full items-center gap-2 rounded-full border border-cream/15 bg-ink/75 p-1.5 pl-5 backdrop-blur-md lg:max-w-md"
            >
              <span className="shrink-0 text-sm text-cream-dim">Have a project ID?</span>
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="GE-7K3Q9" className="min-w-0 flex-1 bg-transparent font-mono uppercase tracking-wider outline-none placeholder:text-cream/25" />
              <button className="rounded-full bg-gold px-4 py-2 text-sm font-bold text-ink">Open</button>
            </form>
          </div>
        </div>
      </section>

      <CashOut />

      <div className="mt-10 lg:mt-12">
        <div>
          <section>
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-2xl font-extrabold tracking-tight lg:text-3xl">Ready for you</h2>
              <span className="text-xs text-cream-dim">{studies ? `${available.length} open` : "Loading…"}</span>
            </div>
            <ul className="mt-4 grid gap-3 lg:mt-5 lg:grid-cols-2 lg:gap-4">
              {jobs.shown.map((t, i) => (
                <li key={t.id} className="rise" style={{ animationDelay: `${0.2 + (i % 8) * 0.06}s` }}>
                  <Link
                    href={`/work/task/${t.id}`}
                    className="group panel woven flex h-full items-center gap-4 rounded-[22px] px-5 pb-4 pt-5 transition hover:-translate-y-0.5 active:scale-[0.98]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[10px] uppercase tracking-[0.2em]" style={{ color: t.dye }}>
                        {KIND_LABEL[t.kind]} · {t.org}
                      </p>
                      <p className="mt-1 font-display text-lg font-bold leading-snug">{t.title}</p>
                      <p className="mt-1.5 text-xs text-cream-dim">
                        ~{t.minutes} min · {t.places - t.filled} places left · <span className="font-mono">{t.id}</span>
                      </p>
                      {t.approvalRate !== undefined && (
                        <p className={`mt-1 text-xs ${t.approvalRate >= 80 ? "text-kente" : t.approvalRate >= 50 ? "text-gold" : "text-madder"}`}>
                          Researcher approves {t.approvalRate}% of work
                        </p>
                      )}
                    </div>
                    <div className="flex w-16 shrink-0 flex-col items-end">
                      <span className="font-display text-2xl font-extrabold leading-none tabular" style={{ color: t.dye }}>
                        {fmtCkb(t.reward)}
                      </span>
                      <span className="mt-1 text-[10px] font-semibold text-cream-dim">CKB</span>
                    </div>
                  </Link>
                </li>
              ))}
              {studies && !available.length && <li className="panel rounded-[22px] p-8 text-center text-cream-dim lg:col-span-2">You&apos;ve done everything open right now. New projects appear here.</li>}
            </ul>
            <ShowMore rest={jobs.rest} size={8} more={jobs.more} less={jobs.less} noun="more jobs" />
          </section>

          {waiting.length > 0 && (
            <section className="mt-10">
              <h3 className="font-display text-lg font-bold">On hold</h3>
              <p className="mt-1 text-sm text-cream-dim">The researcher is taking a look. You&apos;re paid automatically if they release it.</p>
              <ul className="mt-3 space-y-2">
                {waiting.map((w) => (
                  <li key={w.id}>
                    <Link href={`/work/task/${w.studyId}`} className="flex items-center gap-3 rounded-2xl border border-gold/20 bg-gold/5 px-4 py-3 text-sm">
                      <span className="h-6 w-1.5 rounded-full" style={{ background: w.dye }} />
                      <span className="min-w-0 flex-1 truncate">{w.studyTitle}</span>
                      <span className="text-gold">+{fmtCkb(w.reward)} on hold</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {all.length > 0 && (
            <section className="mt-10">
              <h3 className="font-display text-lg font-bold">Recent payouts</h3>
              {onTheWay.length > 0 && (
                <p className="mt-1 text-sm text-cream-dim">
                  Payouts on their way are sent as soon as your wallet is set up and online. Keep GigEarn open.
                </p>
              )}
              <ul className="mt-3 divide-y divide-cream/8 overflow-hidden rounded-[22px] border border-cream/10">
                {paid.shown.map((p) => (
                  <li key={p.id}>
                    <button onClick={() => setOpen(p)} className="flex w-full items-center gap-3 bg-night/60 px-4 py-3 text-left transition hover:bg-dusk/70">
                      <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: p.dye }} />
                      <span className="min-w-0 flex-1 truncate text-sm">{p.studyTitle}</span>
                      <span className="font-mono text-xs text-cream-dim">
                        {p.status === "succeeded" ? (p.seconds ? `${p.seconds.toFixed(2)}s` : "paid") : p.status === "failed" ? "failed" : "on its way"}
                      </span>
                      <span className="w-16 text-right font-display font-bold text-gold">+{fmtCkb(p.amount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <ShowMore rest={paid.rest} size={8} more={paid.more} less={paid.less} noun="more payouts" />
            </section>
          )}
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/70 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => setOpen(null)}>
          <div className="rise panel w-full max-w-lg rounded-t-[30px] p-6 pb-10 sm:rounded-[30px] sm:p-8" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-cream/25 sm:hidden" />
            <div className="h-2 w-full rounded-full" style={{ background: open.dye }} />
            <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim">Receipt · {open.studyId}</p>
            <p className="mt-1 font-display text-2xl font-bold">{open.studyTitle}</p>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="stitch flex justify-between py-3">
                <dt className="text-cream-dim">Amount</dt>
                <dd className="font-display text-xl font-extrabold text-gold">+{fmtCkb(open.amount)} CKB</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-cream-dim">Status</dt>
                <dd>{open.status === "succeeded" ? "Paid over Fiber" : open.status === "failed" ? "Failed" : "On its way"}</dd>
              </div>
              {open.seconds !== undefined && (
                <div className="flex justify-between">
                  <dt className="text-cream-dim">Paid in</dt>
                  <dd className="font-mono">{open.seconds.toFixed(2)} s</dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-cream-dim">Payment</dt>
                <dd className="truncate font-mono">{open.paymentHash ?? "–"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-cream-dim">When</dt>
                <dd>{new Date(open.createdAt).toLocaleString()}</dd>
              </div>
            </dl>
            {open.simulated && <p className="mt-6 rounded-xl bg-gold/10 px-3 py-2 text-xs text-gold">Made before payouts ran over Fiber, so there is no payment hash.</p>}
            {open.error && open.status !== "succeeded" && <p className="mt-6 rounded-xl bg-madder/10 px-3 py-2 text-xs text-madder">Last try: {open.error}</p>}
          </div>
        </div>
      )}
    </main>
  );
}
