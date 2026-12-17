import "server-only";
import { notifyPaid } from "./notify";
import { all, get, run } from "./db";
import { advance, walletOf } from "./wallet";
import { CKB, getPayment, keysend } from "@/lib/fiber/hub";

/*
  Real payouts. An approved submission creates a 'queued' payout row; payQueued() sends it
  from the hub to the worker's browser node as a keysend payment over their one-way channel.

  Rules that keep a worker from being paid twice:
  - a row is claimed (queued -> sent) in one UPDATE before anything is sent
  - once the hub returns a payment hash it is stored, and that payment is only ever
    re-checked with get_payment, never sent again
  - only a payment the hub reports as Failed goes back to the queue
*/

type Row = { id: string; worker: string; study_id: string; amount: number; status: string; payment_hash: string | null; attempts: number };

const MAX_ATTEMPTS = 8;
const shannons = (amount: number) => BigInt(Math.round(amount * 100)) * (CKB / 100n);

async function settle(hash: string, timeoutMs: number) {
  let p = await getPayment(hash);
  const end = Date.now() + timeoutMs;
  while (p.status !== "Success" && p.status !== "Failed" && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 100));
    p = await getPayment(hash);
  }
  return p;
}

async function sendOne(row: Row, pubkey: string) {
  const claimed = await run("UPDATE payouts SET status = 'sent', attempts = attempts + 1 WHERE id = ? AND status = 'queued'", row.id);
  if (claimed !== 1) return; // someone else has it
  const t0 = performance.now();
  let hash: string;
  try {
    hash = (await keysend(pubkey, shannons(row.amount))).payment_hash;
  } catch (e) {
    // the hub refused before creating a payment (no route, peer offline): nothing was sent
    await requeue(row.id, (e as Error).message);
    return;
  }
  await run("UPDATE payouts SET payment_hash = ? WHERE id = ?", hash, row.id);
  const p = await settle(hash, 15_000).catch(() => null);
  if (p?.status === "Success") {
    const seconds = Math.round((performance.now() - t0) / 10) / 100;
    await run("UPDATE payouts SET status = 'succeeded', seconds = ?, error = NULL, paid_at = ? WHERE id = ?", seconds, Date.now(), row.id);
    await notifyPaid({ ...row, seconds });
  } else if (p?.status === "Failed") {
    await requeue(row.id, p.failed_error ?? "Payment failed");
  }
  // still in flight: left as 'sent' with its hash, recheck() finishes it later
}

async function requeue(id: string, error: string) {
  const r = await get<{ attempts: number }>("SELECT attempts FROM payouts WHERE id = ?", id);
  const status = (r?.attempts ?? 0) >= MAX_ATTEMPTS ? "failed" : "queued";
  await run("UPDATE payouts SET status = ?, payment_hash = NULL, error = ? WHERE id = ?", status, error.slice(0, 300), id);
}

/** Finish payouts that were still in flight when we stopped watching them. */
async function recheck(worker: string) {
  const rows = await all<Row>("SELECT * FROM payouts WHERE worker = ? AND status = 'sent' AND payment_hash IS NOT NULL", worker);
  for (const r of rows) {
    const p = await getPayment(r.payment_hash!).catch(() => null);
    if (p?.status === "Success") {
      await run("UPDATE payouts SET status = 'succeeded', error = NULL, paid_at = ? WHERE id = ?", Date.now(), r.id);
      await notifyPaid(r);
    } else if (p?.status === "Failed") {
      await requeue(r.id, p.failed_error ?? "Payment failed");
    }
  }
}

// one flush at a time per worker
const flushing = new Map<string, Promise<void>>();

/**
 * Pay everything this worker is owed, if their wallet can take it now.
 * Called right after an approval, and by the worker's browser while GigEarn is open.
 */
export function payQueued(worker: string): Promise<void> {
  const cur = flushing.get(worker);
  if (cur) return cur;
  const p = (async () => {
    const w = await walletOf(worker);
    if (!w) return;
    await recheck(worker);
    const rows = await all<Row>("SELECT * FROM payouts WHERE worker = ? AND status = 'queued' AND simulated = 0 ORDER BY created_at", worker);
    if (!rows.length) return;
    const need = Math.max(...rows.map((r) => r.amount));
    const state = await advance(worker, need);
    if (state.stage !== "ready" || !state.online) return;
    for (const r of rows) await sendOne(r, w.pubkey);
  })().finally(() => flushing.delete(worker));
  flushing.set(worker, p);
  return p;
}

/** CKB a worker has been approved for but not received yet. */
export async function owed(worker: string): Promise<number> {
  const r = await get<{ n: number }>("SELECT COALESCE(SUM(amount), 0) AS n FROM payouts WHERE worker = ? AND status IN ('queued', 'sent')", worker);
  return r?.n ?? 0;
}
