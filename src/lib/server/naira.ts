import "server-only";
import { get, run } from "./db";
import { NIGERIAN_BANKS } from "@/lib/banks";

/*
  Cash-out to a Nigerian bank account in naira is not built yet: it needs a licensed off-ramp
  partner. Until then, workers who want it join a waitlist (bank name only), and see roughly
  what their earnings would be in naira at today's CKB price.
*/

let cached: { ngn: number; at: number } | null = null;

/** Naira per CKB at today's (mainnet) price, from CoinGecko, cached for 10 minutes. Null if unavailable. */
export async function ckbInNaira(): Promise<number | null> {
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.ngn;
  try {
    const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=nervos-network&vs_currencies=ngn", { signal: AbortSignal.timeout(4000) });
    const j = (await r.json()) as { "nervos-network"?: { ngn?: number } };
    const ngn = j["nervos-network"]?.ngn;
    if (typeof ngn !== "number" || !(ngn > 0)) return cached?.ngn ?? null;
    cached = { ngn, at: Date.now() };
    return ngn;
  } catch {
    return cached?.ngn ?? null;
  }
}

export async function nairaStatus(uid: string) {
  const mine = await get<{ bank: string | null; at: number }>("SELECT bank, at FROM naira_waitlist WHERE uid = ?", uid);
  const count = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM naira_waitlist"))?.n ?? 0;
  return { joined: !!mine, bank: mine?.bank ?? null, waiting: Number(count), rate: await ckbInNaira() };
}

export async function joinNaira(uid: string, bank: string | undefined, earnedCkb: number | undefined) {
  const b = NIGERIAN_BANKS.find((x) => x === bank) ?? null;
  const earned = typeof earnedCkb === "number" && earnedCkb >= 0 && earnedCkb < 1e7 ? earnedCkb : null;
  await run(
    "INSERT INTO naira_waitlist (uid, bank, earned_ckb, at) VALUES (?, ?, ?, ?) ON CONFLICT (uid) DO UPDATE SET bank = EXCLUDED.bank, earned_ckb = EXCLUDED.earned_ckb",
    uid,
    b,
    earned,
    Date.now(),
  );
  return nairaStatus(uid);
}
