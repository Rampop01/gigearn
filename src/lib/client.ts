"use client";

/** Anonymous user id kept in this browser. DEMO: replaced by real sign-in before launch. */
export function myUid(): string {
  const KEY = "gigearn.uid";
  let v = localStorage.getItem(KEY);
  if (!v) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    v = "u_" + Array.from(bytes, (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
    localStorage.setItem(KEY, v);
  }
  return v;
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? (init?.body ? "POST" : "GET"),
    headers: { "content-type": "application/json", "x-gigearn-uid": myUid() },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

export const fmtCkb = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
