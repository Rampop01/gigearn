"use client";

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { account, api, setAccount } from "@/lib/client";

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

  // a session the server no longer accepts is dropped
  useEffect(() => {
    if (!raw) return;
    void api<{ account: { address: string } | null }>("/api/auth")
      .then((r) => !r.account && setAccount(null))
      .catch(() => {});
  }, [raw]);

  if (!me) {
    return (
      <Link href={`/signin?next=${encodeURIComponent(path)}`} className="rounded-full border border-cream/20 px-3 py-1.5 text-xs font-semibold hover:border-gold/60">
        Sign in
      </Link>
    );
  }
  return (
    <button
      title={`Signed in as ${me.address}. Click to sign out`}
      onClick={() => {
        if (confirm("Sign out of GigEarn on this browser?")) {
          setAccount(null);
          location.reload();
        }
      }}
      className="flex items-center gap-2 rounded-full bg-kente/15 px-3 py-1.5 font-mono text-xs text-kente"
    >
      <span className="size-1.5 rounded-full bg-kente" />
      {me.address.slice(0, 7)}…{me.address.slice(-4)}
    </button>
  );
}
