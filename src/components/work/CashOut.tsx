"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { account, api, fmtCkb } from "@/lib/client";
import { MIN_CASHOUT_CKB, useWallet, type CashStep } from "@/lib/wallet/WalletProvider";
import { NIGERIAN_BANKS } from "@/lib/banks";

/*
  "Your wallet": what the worker has earned that is still in their payment channel, and a way to
  move it to a CKB address of their own. The browser closes the channel and sends the earnings;
  see cashOut() in WalletProvider and src/lib/server/cashout.ts.
*/

type Cashout = { id: string; amount: number; to: string; status: "closing" | "sending" | "sent" | "failed"; closeTx: string | null; sendTx: string | null; error: string | null; createdAt: number };

const EXPLORER = "https://testnet.explorer.nervos.org/transaction/";
const STEPS: CashStep["stage"][] = ["closing", "confirming", "sending", "done"];
const STEP_LABEL: Record<CashStep["stage"], string> = {
  closing: "Close your payment channel",
  confirming: "Wait for it to confirm on CKB",
  sending: "Send your earnings to your address",
  done: "Done",
};
type Naira = { joined: boolean; bank: string | null; waiting: number; rate: number | null };
const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;

const short = (s: string) => `${s.slice(0, 10)}…${s.slice(-6)}`;

export default function CashOut() {
  const wallet = useWallet();
  const [inChannel, setInChannel] = useState<number | null>(null);
  const [history, setHistory] = useState<Cashout[]>([]);
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState(() => (typeof window === "undefined" ? "" : (localStorage.getItem("gigearn.cashoutTo") ?? account()?.address ?? "")));
  const [step, setStep] = useState<CashStep | null>(null);
  // "ckb" works today; "naira" (to a Nigerian bank account) is coming soon: a waitlist for now
  const [method, setMethod] = useState<"ckb" | "naira">("ckb");
  const [ngn, setNgn] = useState<Naira | null>(null);
  const [bank, setBank] = useState("");
  const [joining, setJoining] = useState(false);
  const [err, setErr] = useState("");
  const busy = step !== null && step.stage !== "done" && !err;
  const ready = wallet?.phase === "ready";

  const refresh = useCallback(async () => {
    if (wallet && ready && !busy) setInChannel(await wallet.earnings().catch(() => null));
    const h = await api<{ cashouts: Cashout[] }>("/api/wallet/cashout").catch(() => null);
    if (h) setHistory(h.cashouts);
  }, [wallet, ready, busy]);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const t = setInterval(refresh, 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [refresh]);

  const openWith = (m: "ckb" | "naira") => {
    setStep(null);
    setErr("");
    setMethod(m);
    setOpen(true);
    void api<Naira>("/api/wallet/naira")
      .then((n) => {
        setNgn(n);
        if (n.bank) setBank(n.bank);
      })
      .catch(() => {});
  };

  const joinNaira = async () => {
    setJoining(true);
    try {
      setNgn(await api<Naira>("/api/wallet/naira", { body: { bank: bank || undefined, earnedCkb: inChannel ?? undefined } }));
    } catch (e) {
      setErr((e as Error).message);
    }
    setJoining(false);
  };

  if (!wallet) return null;
  const amount = inChannel ?? 0;
  const enough = amount >= MIN_CASHOUT_CKB;

  const go = async () => {
    setErr("");
    setStep({ stage: "closing", detail: "Starting" });
    try {
      localStorage.setItem("gigearn.cashoutTo", to.trim());
      await wallet.cashOut(to.trim(), setStep);
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <section className="rise panel woven mt-6 flex flex-col gap-5 rounded-[28px] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim">Your wallet</p>
        <p className="mt-2 flex items-end gap-2">
          <span className="font-display text-4xl font-extrabold tabular">{inChannel === null ? "–" : fmtCkb(Math.floor(amount * 100) / 100)}</span>
          <span className="pb-1 font-display text-lg font-bold text-gold">CKB</span>
        </p>
        <p className="mt-1 text-sm text-cream-dim">
          {!ready
            ? "Shows once your wallet is ready."
            : enough
              ? "Ready to move to a CKB address of yours."
              : `In your payment channel. You can cash out from ${MIN_CASHOUT_CKB} CKB.`}
        </p>
        {ready && amount > 0 && (
          <p className="mt-2 text-xs text-cream-dim">Your earnings stay in this browser until you cash out. Cash out before clearing its data.</p>
        )}
        {wallet.elsewhere > 0 && (
          <p className="mt-2 rounded-xl bg-gold/10 px-3 py-2 text-xs text-gold">
            You also have {fmtCkb(wallet.elsewhere)} CKB on another device or browser. Open GigEarn there, signed in, to cash it out.
          </p>
        )}
        {history[0] && (
          <p className="mt-2 text-xs text-cream-dim">
            Last cash-out: {fmtCkb(history[0].amount)} CKB ·{" "}
            {history[0].status === "sent" && history[0].sendTx ? (
              <a className="text-kente underline" href={EXPLORER + history[0].sendTx} target="_blank" rel="noreferrer">
                sent
              </a>
            ) : history[0].status === "failed" ? (
              <span className="text-madder">didn&apos;t finish</span>
            ) : (
              <span className="text-gold">in progress</span>
            )}
          </p>
        )}
      </div>
      <div className="flex flex-col items-stretch gap-2 sm:items-end">
        <button disabled={!ready || !enough} onClick={() => openWith("ckb")} className="rounded-full bg-gold px-6 py-3 font-bold text-ink transition disabled:opacity-35">
          Cash out
        </button>
        <button onClick={() => openWith("naira")} className="text-xs text-cream-dim underline-offset-4 hover:text-gold hover:underline">
          Want naira in your bank? Coming soon
        </button>
      </div>

      {/* rendered on <body>: the animated panel would otherwise trap and clip a fixed overlay */}
      {open &&
        createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/70 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => !busy && setOpen(false)}>
          <div className="rise panel w-full max-w-lg rounded-t-[30px] p-6 pb-10 sm:rounded-[30px] sm:p-8" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-cream/25 sm:hidden" />
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim">Cash out</p>
            <p className="mt-1 font-display text-3xl font-extrabold">
              {fmtCkb(Math.floor((step?.amount ?? amount) * 100) / 100)} <span className="text-gold">CKB</span>
            </p>

            {!step && (
              <div className="mt-6 flex rounded-full bg-night p-1 text-sm" role="tablist" aria-label="How to receive your money">
                {(
                  [
                    ["ckb", "CKB address"],
                    ["naira", "Bank account (₦)"],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    role="tab"
                    aria-selected={method === m}
                    onClick={() => setMethod(m)}
                    className={`flex-1 rounded-full px-4 py-2 font-semibold transition ${method === m ? "bg-cream text-ink" : "text-cream-dim"}`}
                  >
                    {label}
                    {m === "naira" && <span className={`ml-1.5 text-[10px] uppercase tracking-wider ${method === m ? "text-ink/60" : "text-gold"}`}>soon</span>}
                  </button>
                ))}
              </div>
            )}

            {!step && method === "naira" && (
              <div className="mt-6">
                <p className="text-lg font-semibold">Cash out to your bank in naira is coming soon.</p>
                {ngn?.rate && amount > 0 ? (
                  <p className="mt-2 text-cream/80">
                    Your {fmtCkb(Math.floor(amount * 100) / 100)} CKB would be about <b className="text-gold">{naira(amount * ngn.rate)}</b> at today&apos;s CKB price.
                  </p>
                ) : ngn?.rate ? (
                  <p className="mt-2 text-cream/80">Today 100 CKB is about <b className="text-gold">{naira(100 * ngn.rate)}</b>.</p>
                ) : null}
                <p className="mt-3 text-sm leading-relaxed text-cream/70">
                  We&apos;re adding transfers to Nigerian bank accounts through a licensed partner. Until then, cash out to a CKB address. Join the list and
                  we&apos;ll tell you when naira is ready.
                </p>
                {ngn?.joined ? (
                  <p className="mt-5 rounded-2xl bg-kente/10 px-4 py-3 text-sm text-kente">
                    You&apos;re on the list{ngn.bank ? ` (${ngn.bank})` : ""}. We&apos;ll let you know when naira cash-out is ready.
                  </p>
                ) : (
                  <>
                    <label className="mt-5 block text-sm text-cream-dim" htmlFor="naira-bank">
                      Your bank (optional; we never ask for your account number here)
                    </label>
                    <select
                      id="naira-bank"
                      value={bank}
                      onChange={(e) => setBank(e.target.value)}
                      className="mt-2 w-full rounded-2xl border border-cream/12 bg-night/70 px-4 py-3.5 text-sm outline-none focus:border-gold/60"
                    >
                      <option value="">Choose your bank…</option>
                      {NIGERIAN_BANKS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                    {err && <p className="mt-4 rounded-xl bg-madder/10 px-3 py-2 text-sm text-madder">{err}</p>}
                    <button onClick={() => void joinNaira()} disabled={joining} className="mt-6 w-full rounded-full bg-gold py-3.5 font-bold text-ink disabled:opacity-40">
                      {joining ? "Adding you…" : "Tell me when naira is ready"}
                    </button>
                  </>
                )}
                <button onClick={() => setMethod("ckb")} className="mt-4 w-full text-sm text-cream-dim underline-offset-4 hover:underline">
                  Cash out to a CKB address instead
                </button>
              </div>
            )}

            {!step && method === "ckb" && (
              <>
                <label className="mt-6 block text-sm text-cream-dim" htmlFor="cashout-to">
                  Send to your CKB testnet address
                </label>
                <input
                  id="cashout-to"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  placeholder="ckt1…"
                  className="mt-2 w-full rounded-2xl border border-cream/12 bg-night/70 px-4 py-3.5 font-mono text-sm outline-none focus:border-gold/60"
                />
                <p className="mt-2 text-xs text-cream-dim">
                  No address yet?{" "}
                  <a className="text-gold underline" href="https://testnet.joyid.dev" target="_blank" rel="noreferrer">
                    Make a JoyID wallet
                  </a>{" "}
                  with a passkey, then copy its address here.
                </p>
                <p className="mt-5 rounded-2xl bg-night/60 px-4 py-3 text-xs leading-relaxed text-cream/75">
                  This closes your payment channel and sends what you&apos;ve earned in it to this address, on chain. It takes a minute or
                  two. Your 100 CKB channel deposit stays in your GigEarn wallet, and a new channel opens for your next payouts.
                </p>
                {err && <p className="mt-4 rounded-xl bg-madder/10 px-3 py-2 text-sm text-madder">{err}</p>}
                {(!ready || !enough) && (
                  <p className="mt-4 text-sm text-cream-dim">You can cash out to a CKB address once you have {MIN_CASHOUT_CKB} CKB in your wallet.</p>
                )}
                <button onClick={go} disabled={!to.trim() || !ready || !enough} className="mt-6 w-full rounded-full bg-gold py-3.5 font-bold text-ink disabled:opacity-40">
                  Cash out {fmtCkb(Math.floor(amount * 100) / 100)} CKB
                </button>
              </>
            )}

            {step && (
              <>
                <ol className="mt-6 space-y-3">
                  {STEPS.map((s, i) => {
                    const at = STEPS.indexOf(step.stage);
                    const state = err && i === at ? "bad" : i < at || step.stage === "done" ? "done" : i === at ? "now" : "todo";
                    return (
                      <li key={s} className="flex items-center gap-3 text-sm">
                        <span
                          className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                            state === "done" ? "bg-kente text-ink" : state === "now" ? "animate-pulse bg-gold text-ink" : state === "bad" ? "bg-madder text-ink" : "bg-cream/10 text-cream/50"
                          }`}
                        >
                          {state === "done" ? "✓" : i + 1}
                        </span>
                        <span className={state === "todo" ? "text-cream/45" : ""}>{STEP_LABEL[s]}</span>
                      </li>
                    );
                  })}
                </ol>
                <dl className="mt-6 space-y-2 text-xs">
                  {step.closeTx && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-cream-dim">Channel closed</dt>
                      <dd>
                        <a className="font-mono text-gold underline" href={EXPLORER + step.closeTx} target="_blank" rel="noreferrer">
                          {short(step.closeTx)}
                        </a>
                      </dd>
                    </div>
                  )}
                  {step.sendTx && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-cream-dim">Sent to you</dt>
                      <dd>
                        <a className="font-mono text-kente underline" href={EXPLORER + step.sendTx} target="_blank" rel="noreferrer">
                          {short(step.sendTx)}
                        </a>
                      </dd>
                    </div>
                  )}
                </dl>
                {err && <p className="mt-4 rounded-xl bg-madder/10 px-3 py-2 text-sm text-madder">{err}</p>}
                {step.stage === "done" && (
                  <p className="mt-5 rounded-2xl bg-kente/10 px-4 py-3 text-sm text-kente">
                    {fmtCkb(step.amount ?? 0)} CKB is on its way to your address. A new payment channel opens by itself for your next payouts.
                  </p>
                )}
                {!busy && (
                  <button onClick={() => setOpen(false)} className="mt-6 w-full rounded-full border border-cream/20 py-3 font-bold">
                    Close
                  </button>
                )}
                {busy && <p className="mt-6 text-center text-xs text-cream-dim">Keep this page open until it finishes.</p>}
              </>
            )}
          </div>
        </div>,
          document.body,
        )}
    </section>
  );
}
