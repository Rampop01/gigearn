"use client";

import { fmtCkb } from "@/lib/client";
import { useWallet, type WalletPhase } from "@/lib/wallet/WalletProvider";

const STEP: Partial<Record<WalletPhase, number>> = { starting: 1, connecting: 1, funding: 2, opening: 3 };

/** A small status line for the worker's in-browser Fiber wallet. */
export default function WalletChip() {
  const w = useWallet();
  if (!w) return null;
  const step = STEP[w.phase];
  const ready = w.phase === "ready";
  const bad = w.phase === "error" || w.phase === "unsupported";
  return (
    <span
      title={w.pubkey ? `Fiber node ${w.pubkey}` : undefined}
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs backdrop-blur ${ready ? "bg-kente/15 text-kente" : bad ? "bg-madder/15 text-madder" : "bg-ink/60 text-cream/80"}`}
    >
      <span className={`size-1.5 rounded-full ${ready ? "bg-kente" : bad ? "bg-madder" : "animate-pulse bg-gold"}`} />
      {ready ? (
        <>
          Fiber wallet ready
          {w.owed > 0 && <span className="text-gold"> · {fmtCkb(w.owed)} CKB on its way</span>}
        </>
      ) : step ? (
        <>
          Setting up your wallet · {step} of 3 · <span className="text-cream/60">{w.detail}</span>
        </>
      ) : (
        w.detail
      )}
    </span>
  );
}
