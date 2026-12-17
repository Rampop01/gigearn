import "server-only";
import { get, run } from "./db";
import { NIGERIAN_BANKS } from "@/lib/banks";

/*
  Cash-out to a Nigerian bank account in naira is not built yet: it needs a licensed off-ramp
  partner. Until then, workers who want it join a waitlist (bank name only).
*/

export async function nairaStatus(uid: string) {
  const mine = await get<{ bank: string | null; at: number }>("SELECT bank, at FROM naira_waitlist WHERE uid = ?", uid);
  const count = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM naira_waitlist"))?.n ?? 0;
  return { joined: !!mine, bank: mine?.bank ?? null, waiting: Number(count) };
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
