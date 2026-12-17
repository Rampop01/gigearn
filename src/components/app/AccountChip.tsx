"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { account, api, participantCode, setAccount } from "@/lib/client";

const subscribe = (cb: () => void) => {
  window.addEventListener("gigearn-account", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("gigearn-account", cb);
    window.removeEventListener("storage", cb);
  };
};
const snapshot = () => localStorage.getItem("gigearn.session");

/** "Sign in" or the signed-in JoyID address, with sign out. */
export default function AccountChip() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const path = usePathname();
  const me = raw ? account() : null;
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // close when clicking elsewhere or pressing Escape
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  // a session the server no longer accepts is dropped
  useEffect(() => {
    if (!raw) return;
    void api<{ account: { address: string } | null }>("/api/auth")
      .then((r) => !r.account && setAccount(null))
      .catch(() => {});
  }, [raw]);

  if (!me) {
    return (
      // a full page load, not <Link>: the Earn pages are cross-origin isolated for the Fiber node,
      // and a client-side move would carry that isolation to /signin and cut off the JoyID popup
      <a href={`/signin?next=${encodeURIComponent(path)}`} className="whitespace-nowrap rounded-full border border-cream/20 px-3 py-1.5 text-xs font-semibold hover:border-gold/60">
        Sign in
      </a>
    );
  }
  const copy = () => {
    void navigator.clipboard?.writeText(me.address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label="Your account"
        className="flex items-center gap-2 whitespace-nowrap rounded-full bg-kente/15 px-3 py-1.5 font-mono text-xs text-kente"
      >
        <span className="size-1.5 rounded-full bg-kente" />
        <span className="hidden sm:inline">{me.address.slice(0, 7)}</span>…{me.address.slice(-4)}
      </button>
      {open && (
        <div className="panel absolute right-0 top-11 z-50 w-[min(20rem,calc(100vw-2rem))] rounded-[22px] p-4 shadow-2xl">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-cream-dim">Signed in with JoyID</p>
          <p className="mt-2 break-all rounded-xl bg-cream/5 p-3 font-mono text-xs leading-relaxed text-cream">{me.address}</p>
          <button onClick={copy} className="mt-2 w-full rounded-full border border-cream/15 py-2 text-sm font-semibold hover:border-gold/60">
            {copied ? "Copied" : "Copy address"}
          </button>
          {me.uid && (
            <p className="mt-3 flex items-center justify-between text-xs text-cream-dim">
              Worker ID <b className="font-mono text-cream">{participantCode(me.uid)}</b>
            </p>
          )}
          <div className="mt-3 border-t border-cream/10 pt-3">
            <button
              onClick={() => {
                setAccount(null);
                location.reload();
              }}
              className="w-full rounded-full bg-madder/15 py-2 text-sm font-semibold text-madder hover:bg-madder/25"
            >
              Sign out
            </button>
            <p className="mt-2 text-center text-[11px] leading-snug text-cream-dim">
              Money in this browser&apos;s wallet stays here. Sign in again to see your history.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
