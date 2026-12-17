"use client";

import { useEffect, useRef, useState } from "react";
import { api, fmtCkb } from "@/lib/client";
import { MIN_FUNDING_CKB } from "@/lib/types";

/*
  Pay a project's budget to the GigEarn treasury on CKB Testnet, with JoyID (passkey) or any
  CKB wallet. The server checks the payment on-chain before the project goes live.
*/

type Request = { subtotal: number; fee: number; total: number; exact: string; to: string; funded: boolean };
type Check = { state: "funded" } | { state: "waiting"; detail: string };

const pendingKey = (id: string) => `gigearn.fund.${id}`;

export default function FundPanel({ studyId, onFunded }: { studyId: string; onFunded: () => void }) {
  const [req, setReq] = useState<Request | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const [manual, setManual] = useState(false);
  const [hash, setHash] = useState("");
  const [copied, setCopied] = useState(false);
  const watching = useRef(false);

  // Earn pages run cross-origin isolated for the Fiber node, which stops the JoyID popup
  // from talking back to us. If we arrived here from there, load this page fresh.
  useEffect(() => {
    if (crossOriginIsolated) location.reload();
  }, []);

  useEffect(() => {
    void api<Request>(`/api/studies/${studyId}/fund`).then(setReq, (e: Error) => setErr(e.message));
  }, [studyId]);

  async function watch(txHash: string) {
    if (watching.current) return;
    watching.current = true;
    localStorage.setItem(pendingKey(studyId), txHash);
    setBusy(true);
    setErr("");
    setStatus("Checking your payment on-chain");
    const end = Date.now() + 5 * 60_000;
    try {
      while (Date.now() < end) {
        const r = await api<Check>(`/api/studies/${studyId}/fund`, { body: { txHash } });
        if (r.state === "funded") {
          localStorage.removeItem(pendingKey(studyId));
          onFunded();
          window.dispatchEvent(new Event("gigearn-notify"));
          return;
        }
        setStatus(r.detail);
        await new Promise((res) => setTimeout(res, 4000));
      }
      setErr("Still not confirmed. It can take a few minutes when the network is busy. Check again shortly.");
    } catch (e) {
      localStorage.removeItem(pendingKey(studyId));
      setErr((e as Error).message);
    } finally {
      watching.current = false;
      setBusy(false);
      setStatus("");
    }
  }

  // a payment sent before a reload: keep checking it
  useEffect(() => {
    const saved = localStorage.getItem(pendingKey(studyId));
    if (saved) queueMicrotask(() => void watch(saved));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studyId]);

  async function payWithJoyId() {
    if (!req) return;
    setBusy(true);
    setErr("");
    setStatus("Opening JoyID");
    try {
      const [{ ccc }, { JoyId }] = await Promise.all([import("@ckb-ccc/core"), import("@ckb-ccc/joy-id")]);
      const client = new ccc.ClientPublicTestnet();
      const signer = new JoyId.CkbSigner(client, "GigEarn", `${location.origin}/favicon.ico`);
      await signer.connect();
      setStatus("Building the payment");
      const { script: lock } = await ccc.Address.fromString(req.to, client);
      const tx = ccc.Transaction.from({ outputs: [{ lock, capacity: ccc.fixedPointFrom(req.exact) }] });
      await tx.completeInputsByCapacity(signer);
      await tx.completeFeeBy(signer, 1000);
      setStatus("Approve the payment in JoyID");
      const txHash = await signer.sendTransaction(tx);
      setBusy(false);
      await watch(txHash);
    } catch (e) {
      const m = (e as Error).message ?? String(e);
      setErr(/insufficient|not enough|capacity/i.test(m) ? `Your JoyID wallet doesn't have ${fmtCkb(req.total)} testnet CKB yet. Get some free from the faucet, then try again.` : m);
      setBusy(false);
      setStatus("");
    }
  }

  if (!req) return <div className="panel woven h-40 animate-pulse rounded-[26px]">{err && <p className="p-6 text-madder">{err}</p>}</div>;
  const tooSmall = req.total < MIN_FUNDING_CKB;

  return (
    <div className="panel woven rounded-[26px] p-6 sm:p-8">
      <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-gold">Draft · fund to publish</p>
      <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <p className="font-display text-5xl font-extrabold tracking-tight tabular [font-stretch:85%]">
            {fmtCkb(req.total)} <span className="text-2xl text-gold">CKB</span>
          </p>
          <dl className="mt-4 space-y-1.5 text-sm text-cream/75">
            <div className="flex justify-between">
              <dt>Rewards for every place</dt>
              <dd className="font-mono">{fmtCkb(req.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Platform fee (10%)</dt>
              <dd className="font-mono">{fmtCkb(req.fee)}</dd>
            </div>
          </dl>
          <p className="mt-4 text-xs leading-relaxed text-cream-dim">
            You pay once, on CKB Testnet. Workers are paid from this budget over Fiber, only for work that passes. Anything unused goes back to you.
          </p>
        </div>

        <div>
          {tooSmall ? (
            <p className="rounded-2xl bg-madder/10 p-4 text-sm text-madder">
              A single CKB payment has to be at least {MIN_FUNDING_CKB} CKB. Add places or raise the reward.
            </p>
          ) : (
            <>
              <button
                disabled={busy}
                onClick={payWithJoyId}
                className="w-full rounded-full bg-gold py-4 font-display text-lg font-extrabold text-ink disabled:opacity-50"
              >
                {busy ? status || "Working…" : `Pay ${fmtCkb(req.total)} CKB with JoyID`}
              </button>
              <p className="mt-2 text-center text-xs text-cream-dim">
                Sign in with a passkey, no seed phrase. Need testnet CKB?{" "}
                <a href="https://faucet.nervos.org" target="_blank" rel="noreferrer" className="text-gold underline">
                  Free faucet
                </a>
              </p>

              <button onClick={() => setManual((m) => !m)} className="mt-5 text-sm text-cream/70 underline-offset-4 hover:underline">
                {manual ? "Hide" : "Pay from another CKB wallet"}
              </button>
              {manual && (
                <div className="mt-3 space-y-3 rounded-2xl border border-cream/10 bg-ink/50 p-4 text-sm">
                  <p className="text-cream/75">
                    Send exactly{" "}
                    <button onClick={() => void navigator.clipboard.writeText(req.exact)} title="Copy amount" className="font-mono font-bold text-cream underline decoration-gold/50 underline-offset-4">
                      {req.exact} CKB
                    </button>{" "}
                    (testnet) to the address below. The last digits tie the payment to this project.
                  </p>
                  <button
                    onClick={() => {
                      void navigator.clipboard.writeText(req.to);
                      setCopied(true);
                    }}
                    className="block w-full break-all rounded-xl bg-night px-3 py-2 text-left font-mono text-xs text-cream/85"
                  >
                    {req.to}
                    <span className="mt-1 block text-gold">{copied ? "Copied" : "Tap to copy"}</span>
                  </button>
                  <p className="text-cream/75">Then paste the transaction ID:</p>
                  <div className="flex gap-2">
                    <input
                      value={hash}
                      onChange={(e) => setHash(e.target.value)}
                      placeholder="0x…"
                      className="min-w-0 flex-1 rounded-full border border-cream/15 bg-transparent px-4 py-2 font-mono text-xs outline-none focus:border-gold"
                    />
                    <button disabled={busy || !hash.trim()} onClick={() => void watch(hash.trim())} className="rounded-full bg-gold px-4 py-2 font-bold text-ink disabled:opacity-40">
                      Check
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
          {busy && status && <p className="mt-4 flex items-center gap-2 font-mono text-xs text-gold"><span className="size-1.5 animate-pulse rounded-full bg-gold" />{status}</p>}
          {err && <p className="mt-4 rounded-xl bg-madder/10 px-3 py-2 text-sm text-madder">{err}</p>}
        </div>
      </div>
    </div>
  );
}
