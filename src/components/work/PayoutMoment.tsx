"use client";

import { useEffect, useRef, useState } from "react";
import Heddles, { type HeddleStep } from "@/components/loom/Heddles";
import LoomCanvas from "@/components/loom/LoomCanvas";
import { fmtCkb } from "@/lib/client";
import { useWallet } from "@/lib/wallet/WalletProvider";
import type { Payout, Submission } from "@/lib/types";

type Phase = "checking" | "paying" | "waiting" | "paid" | "review" | "rejected" | "error";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The money moment. The server's verdict is revealed heddle by heddle; an approved
 * submission is paid and lands with the elapsed time.
 */
export default function PayoutMoment({
  dye,
  reward,
  run,
  onDone,
}: {
  dye: string;
  reward: number;
  run: () => Promise<Submission>;
  onDone: (payoutId: string | null) => void;
}) {
  const [phase, setPhase] = useState<Phase>("checking");
  const [steps, setSteps] = useState<HeddleStep[]>(
    ["Rules", "Check", "AI", "Trust"].map((label, i) => ({ key: String(i), label, status: i === 0 ? "running" : "idle" })),
  );
  const [progress, setProgress] = useState(0.5);
  const [elapsed, setElapsed] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [result, setResult] = useState<Submission | null>(null);
  const [error, setError] = useState("");
  const ran = useRef(false);
  const wallet = useWallet();
  const walletRef = useRef(wallet);
  useEffect(() => {
    walletRef.current = wallet;
  });

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    (async () => {
      let sub: Submission;
      try {
        [sub] = await Promise.all([run(), wait(500)]);
      } catch (e) {
        setError((e as Error).message);
        setPhase("error");
        return;
      }
      setResult(sub);
      const checks = sub.checks;
      setSteps(checks.map((c, i) => ({ key: c.key, label: c.label, status: i === 0 ? "running" : "idle" })));
      for (let k = 0; k < checks.length; k++) {
        setSteps((s) => s.map((x, j) => (j === k ? { ...x, status: "running" } : x)));
        setProgress(k + 0.5);
        await wait(520);
        setSteps((s) => s.map((x, j) => (j === k ? { ...x, status: checks[k].status, detail: checks[k].detail } : x)));
        setProgress(k + 1);
        await wait(200);
        if (checks[k].status === "fail") break;
      }
      if (sub.status === "rejected") return setPhase("rejected");
      if (sub.status === "review" || !sub.payout) return setPhase("review");
      setProgress(5);
      setPhase("paying");
      let paid: Payout | undefined = sub.payout.status === "succeeded" ? sub.payout : undefined;
      if (!paid) {
        // not sent yet: usually the wallet is still being set up. Keep nudging it until the payment lands.
        setPhase("waiting");
        const id = sub.payout.id;
        const deadline = Date.now() + 5 * 60_000;
        while (!paid && Date.now() < deadline) {
          const list = await walletRef.current?.sync();
          paid = list?.find((p) => p.id === id && p.status === "succeeded");
          if (!paid) await wait(2500);
        }
        if (!paid) return; // stays on the waiting screen; the payout is still queued
        setResult({ ...sub, payout: paid });
        setPhase("paying");
      }
      // count up to the payout's measured time
      const target = paid.seconds ?? 0.3;
      const t0 = performance.now();
      await new Promise<void>((resolve) => {
        const tick = () => {
          const s = (performance.now() - t0) / 1000;
          setElapsed(Math.min(s, target));
          if (s >= target) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      setPhase("paid");
      setPulse((n) => n + 1);
      navigator.vibrate?.([20, 40, 70]);
    })();
  }, [run]);

  const checking = phase === "checking" || phase === "paying";

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-ink">
      <LoomCanvas
        className={`fixed inset-0 h-full w-full transition-opacity duration-1000 ${phase === "paid" ? "opacity-100" : "opacity-35"}`}
        fell={0.78}
        rowMs={phase === "paid" ? 380 : 1200}
        pulseSignal={pulse}
        pulseDye={dye}
      />
      <div className="relative z-10 mx-auto flex min-h-full max-w-2xl flex-col px-5 pt-[8vh]">
        {phase !== "paid" && (
          <div className="rise">
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim">
              {phase === "paying" ? "Approved · sending payment" : phase === "waiting" ? "Approved · setting up your wallet" : phase === "review" ? "Payment on hold" : phase === "rejected" ? "Not approved" : "Checking your submission"}
            </p>
            <h2 className="mt-2 font-display text-4xl font-extrabold leading-none tracking-tight [font-stretch:85%] sm:text-5xl">
              {phase === "waiting" ? (
                "Nearly paid."
              ) : phase === "paying" ? (
                <>
                  Sending over Fiber<span className="animate-pulse">…</span>
                </>
              ) : phase === "review" ? (
                "Almost there."
              ) : phase === "rejected" ? (
                "This one didn't pass."
              ) : phase === "error" ? (
                "Something went wrong."
              ) : (
                "Weaving your thread"
              )}
            </h2>
            {phase !== "error" && phase !== "waiting" && (
              <div className="mt-8 pb-4">
                <Heddles steps={steps} progress={progress} dye={dye} compact />
              </div>
            )}
            {phase === "paying" && (
              <p className="mt-2 font-mono text-5xl font-bold tabular" style={{ color: dye }}>
                {elapsed.toFixed(2)}s
              </p>
            )}
            {phase === "waiting" && (
              <div className="panel mt-4 rounded-3xl p-6">
                <p className="text-lg leading-relaxed">
                  Approved. Your <b>{fmtCkb(reward)} CKB</b> goes out the moment your wallet is ready.
                </p>
                <p className="mt-3 text-sm text-cream-dim">
                  The first time, GigEarn sets up a wallet in this browser and opens a payment channel to it. That takes a minute or two, once.
                </p>
                <p className="mt-4 flex items-center gap-2 font-mono text-xs text-gold">
                  <span className="size-1.5 animate-pulse rounded-full bg-gold" />
                  {wallet?.detail ?? "Waiting for your wallet"}
                </p>
                <button onClick={() => onDone(null)} className="mt-6 w-full rounded-full border border-cream/15 py-3.5 font-bold text-cream">
                  Keep going, it&apos;ll arrive on its own
                </button>
              </div>
            )}
            {(phase === "review" || phase === "rejected" || phase === "error") && (
              <div className={`panel mt-4 rounded-3xl p-6 ${phase === "rejected" ? "border-madder/40" : ""}`}>
                <p className="text-lg leading-relaxed">{phase === "error" ? error : result?.reason}</p>
                {phase === "review" && <p className="mt-3 text-sm text-cream-dim">You&apos;ll find it under “On hold” on your Earn page. If the researcher releases it, you&apos;re paid automatically.</p>}
                <button onClick={() => onDone(null)} className="mt-6 w-full rounded-full bg-gold py-4 font-bold text-ink">
                  Back to projects
                </button>
              </div>
            )}
            {checking && <div className="h-24" />}
          </div>
        )}

        {phase === "paid" && result?.payout && (
          <div className="flex flex-1 flex-col items-center text-center">
            <p className="rise font-mono text-[11px] uppercase tracking-[0.35em] text-kente">✓ Approved & paid</p>
            <div
              className="rise mt-4 font-display font-extrabold leading-[0.8] tracking-[-0.02em] [font-stretch:80%]"
              style={{ fontSize: "clamp(6rem, 30vw, 13rem)", animationDelay: "0.1s", color: dye, textShadow: `0 0 80px ${dye}66` }}
            >
              <span className="mr-[0.06em] inline-block align-[0.08em] text-[0.62em]">+</span>
              {fmtCkb(reward)}
            </div>
            <p className="rise mt-2 font-display text-2xl font-bold" style={{ animationDelay: "0.2s" }}>
              CKB in your wallet
            </p>
            <div className="rise panel mt-6 inline-flex items-baseline gap-2 rounded-full px-5 py-2.5" style={{ animationDelay: "0.3s" }}>
              <span className="text-cream-dim">Paid in</span>
              <span className="font-mono text-xl font-bold text-cream">{elapsed.toFixed(2)}s</span>
            </div>
            {result.payout.simulated && (
              <p className="rise mt-3 rounded-full bg-gold/10 px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-gold" style={{ animationDelay: "0.4s" }}>
                Demo payout · simulated
              </p>
            )}
            <button
              onClick={() => onDone(result.payout!.id)}
              className="rise mb-10 mt-auto w-full max-w-sm rounded-full bg-gold py-4 font-display text-lg font-extrabold text-ink"
              style={{ animationDelay: "0.6s" }}
            >
              Weave it into my cloth
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
