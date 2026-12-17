"use client";

/*
  Sign in with JoyID (a passkey: Face ID, fingerprint or screen lock, nothing to install).
  This page isn't cross-origin isolated, so the JoyID popup works here; the Earn pages are
  isolated for the Fiber node and can't open it.
*/
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, setAccount } from "@/lib/client";
import { signInMessage } from "@/lib/signin-message";
import AppHeader from "./AppHeader";

export default function SignIn() {
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/work";
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  // reached by an in-app move from an isolated page: reload so the JoyID popup can talk back to us
  useEffect(() => {
    if (window.crossOriginIsolated) location.reload();
  }, []);

  const go = async () => {
    setErr("");
    setBusy("Opening JoyID");
    try {
      const [{ ccc }, { JoyId }] = await Promise.all([import("@ckb-ccc/core"), import("@ckb-ccc/joy-id")]);
      const signer = new JoyId.CkbSigner(new ccc.ClientPublicTestnet(), "GigEarn", `${location.origin}/favicon.ico`);
      await signer.connect();
      const address = await signer.getRecommendedAddress();
      const at = new Date().toISOString();
      setBusy("Approve the sign-in in JoyID");
      const sig = await signer.signMessage(signInMessage(address, at));
      setBusy("Checking");
      const r = await api<{ token: string; address: string; uid: string }>("/api/auth", {
        body: { address, at, signature: { signature: sig.signature, identity: sig.identity, signType: sig.signType } },
      });
      setAccount({ address: r.address, token: r.token, uid: r.uid });
      // a full load: the Earn pages need a fresh, isolated page for the wallet
      location.href = next;
    } catch (e) {
      const m = (e as Error).message;
      setErr(/closed|cancel|reject/i.test(m) ? "Sign-in was cancelled." : m);
      setBusy("");
    }
  };

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-24 pt-4 sm:px-6 lg:px-10 lg:pt-6">
      <AppHeader />
      <section className="rise panel woven mx-auto mt-16 max-w-lg rounded-[30px] p-8 sm:p-10">
        <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cream-dim">Your account</p>
        <h1 className="mt-3 font-display text-4xl font-extrabold leading-[0.98] tracking-tight">Sign in with a passkey</h1>
        <p className="mt-4 text-cream/75">
          GigEarn uses JoyID: your face, fingerprint or screen lock is your login. There&apos;s no password and nothing to install.
        </p>
        <ul className="mt-6 space-y-2 text-sm text-cream/80">
          <li>● Your projects and payout history follow you to any device</li>
          <li>● Cash-outs go to your JoyID address by default</li>
          <li>● What you did before signing in, on this browser, moves to your account</li>
        </ul>
        {err && <p className="mt-6 rounded-xl bg-madder/10 px-3 py-2 text-sm text-madder">{err}</p>}
        <button onClick={go} disabled={!!busy} className="mt-8 w-full rounded-full bg-gold py-3.5 font-bold text-ink disabled:opacity-60">
          {busy || "Continue with JoyID"}
        </button>
        <p className="mt-4 text-center text-xs text-cream-dim">Testnet. New to JoyID? It creates your wallet in the same step.</p>
      </section>
    </main>
  );
}
