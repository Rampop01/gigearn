"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";

type Item = { id: string; title: string; body: string | null; href: string | null; read: boolean; at: number };

const ago = (t: number) => {
  const s = Math.max(1, Math.round((Date.now() - t) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

/** In-app notifications: payouts, decisions and review requests for workers; funding, answers to decide, a full project and refunds for researchers. */
export default function Bell() {
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const r = await api<{ items: Item[]; unread: number }>("/api/notifications").catch(() => null);
    if (r) {
      setItems(r.items);
      setUnread(r.unread);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => document.visibilityState === "visible" && void load(), 15_000);
    const refresh = () => void load();
    window.addEventListener("gigearn-account", refresh);
    // pages announce things that usually come with a notification (a project funded, an answer sent)
    window.addEventListener("gigearn-notify", refresh);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      window.removeEventListener("gigearn-account", refresh);
      window.removeEventListener("gigearn-notify", refresh);
    };
  }, [load]);

  // close when clicking elsewhere
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (!next) return;
    // always show the latest, not what the last poll saw
    const r = await api<{ items: Item[]; unread: number }>("/api/notifications").catch(() => null);
    if (r) setItems(r.items);
    if (r?.unread || unread) {
      setUnread(0);
      void api("/api/notifications", { method: "POST" }).catch(() => {});
    }
  };

  return (
    <div ref={box} className="relative">
      <button
        onClick={toggle}
        aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
        aria-expanded={open}
        className="relative grid size-9 place-items-center rounded-full border border-cream/15 text-cream/80 transition hover:border-gold/60"
      >
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid min-w-[18px] place-items-center rounded-full bg-gold px-1 text-[10px] font-bold leading-[18px] text-ink">{unread > 9 ? "9+" : unread}</span>
        )}
      </button>
      {open && (
        <div className="panel absolute right-0 top-11 z-50 max-h-[70vh] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-[22px] p-2 shadow-2xl">
          <p className="px-3 pb-1 pt-2 font-mono text-[10px] uppercase tracking-[0.25em] text-cream-dim">Notifications</p>
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-cream-dim">Nothing yet. Payouts and updates show up here.</p>
          ) : (
            <ul>
              {items.map((n) => {
                const inner = (
                  <>
                    <span className="flex items-start justify-between gap-3">
                      <span className="font-semibold">{n.title}</span>
                      {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-gold" aria-label="new" />}
                    </span>
                    {n.body && <span className="mt-0.5 block text-cream/70">{n.body}</span>}
                    <span className="mt-1 block text-xs text-cream-dim">{ago(n.at)}</span>
                  </>
                );
                return (
                  <li key={n.id}>
                    {n.href ? (
                      <Link href={n.href} onClick={() => setOpen(false)} className="block rounded-2xl px-3 py-2.5 text-sm hover:bg-cream/5">
                        {inner}
                      </Link>
                    ) : (
                      <div className="rounded-2xl px-3 py-2.5 text-sm">{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
