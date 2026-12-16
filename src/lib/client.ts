"use client";

const SESSION = "gigearn.session";
export type Account = { address: string; token: string; uid?: string };

/** The JoyID account signed in on this browser, if any. */
export function account(): Account | null {
  try {
    return JSON.parse(localStorage.getItem(SESSION) ?? "null") as Account | null;
  } catch {
    return null;
  }
}
export function setAccount(a: Account | null) {
  if (a) localStorage.setItem(SESSION, JSON.stringify(a));
  else localStorage.removeItem(SESSION);
  window.dispatchEvent(new Event("gigearn-account"));
}

/** The id the server knows this person by: the account's when signed in. */
export function effectiveUid(): string {
  return account()?.uid ?? myUid();
}

/** The short code a worker is known by in a researcher's own survey tool. */
export const participantCode = (id: string) => `W-${id.slice(2, 8).toUpperCase()}`;

/** Anonymous id kept in this browser; signing in with JoyID moves what it did to the account. */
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
    headers: { "content-type": "application/json", "x-gigearn-uid": myUid(), ...(account() ? { "x-gigearn-auth": account()!.token } : {}) },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  // the session expired or was revoked: fall back to the anonymous id
  if (res.status === 401 && account() && path !== "/api/auth") setAccount(null);
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

export const fmtCkb = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
