import "server-only";
import { notify } from "./notify";
import { all, get, run } from "./db";

/*
  Cashing out. The worker's browser does the work, because only it holds the node's keys:
    1. closing - its Fiber node closes the channel with the hub; everything in it lands in the
                 node's own on-chain wallet
    2. sending - it sends the earnings from that wallet to the address the worker chose
  The 100 CKB channel deposit stays in the node's wallet, so the next channel opens without a
  new grant from the treasury. The browser reports each step here, and wallet setup waits while
  a cash-out is running so the hub doesn't start a new channel with the same coins.
*/

export type CashoutStatus = "closing" | "sending" | "sent" | "failed";
export type Cashout = {
  id: string;
  amount: number;
  to: string;
  status: CashoutStatus;
  closeTx: string | null;
  sendTx: string | null;
  error: string | null;
  createdAt: number;
};

type Row = { id: string; uid: string; channel_id: string; to_address: string; amount: number; status: CashoutStatus; close_tx: string | null; send_tx: string | null; error: string | null; created_at: number };

/** A cash-out that started this recently and hasn't finished still holds the wallet. */
const ACTIVE_MS = 15 * 60_000;
const HASH = /^0x[0-9a-f]{64}$/;

const view = (r: Row): Cashout => ({ id: r.id, amount: r.amount, to: r.to_address, status: r.status, closeTx: r.close_tx, sendTx: r.send_tx, error: r.error, createdAt: r.created_at });

export async function cashouts(uid: string): Promise<Cashout[]> {
  return (await all<Row>("SELECT * FROM cashouts WHERE uid = ? ORDER BY created_at DESC LIMIT 20", uid)).map(view);
}

export async function activeCashout(uid: string): Promise<Row | null> {
  return (await get<Row>("SELECT * FROM cashouts WHERE uid = ? AND status IN ('closing', 'sending') AND created_at > ? ORDER BY created_at DESC LIMIT 1", uid, Date.now() - ACTIVE_MS)) ?? null;
}

type Update = { id?: string; channelId?: string; to?: string; amount?: number; status?: CashoutStatus; closeTx?: string; sendTx?: string; error?: string };

/** Record a step reported by the worker's browser. */
export async function recordCashout(uid: string, u: Update): Promise<Cashout> {
  if (u.closeTx && !HASH.test(u.closeTx)) throw new Error("Invalid closing transaction hash");
  if (u.sendTx && !HASH.test(u.sendTx)) throw new Error("Invalid transfer hash");
  const now = Date.now();
  if (!u.id) {
    if (!u.channelId || !HASH.test(u.channelId)) throw new Error("channelId required");
    if (!u.to || !/^ckt1[0-9a-z]{40,120}$/.test(u.to)) throw new Error("A CKB testnet address (ckt1…) is required");
    if (!(Number(u.amount) > 0)) throw new Error("amount required");
    if (await activeCashout(uid)) throw new Error("A cash-out is already running");
    const id = `co_${now.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    await run(
      "INSERT INTO cashouts (id, uid, channel_id, to_address, amount, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'closing', ?, ?)",
      id,
      uid,
      u.channelId,
      u.to,
      Number(u.amount),
      now,
      now,
    );
    return view((await get<Row>("SELECT * FROM cashouts WHERE id = ?", id))!);
  }
  const cur = await get<Row>("SELECT * FROM cashouts WHERE id = ? AND uid = ?", u.id, uid);
  if (!cur) throw new Error("No such cash-out");
  if (cur.status === "sent") return view(cur);
  await run(
    "UPDATE cashouts SET status = ?, amount = ?, close_tx = ?, send_tx = ?, error = ?, updated_at = ? WHERE id = ?",
    u.status ?? cur.status,
    u.amount !== undefined && Number(u.amount) > 0 ? Number(u.amount) : cur.amount,
    u.closeTx ?? cur.close_tx,
    u.sendTx ?? cur.send_tx,
    u.error ?? (u.status === "failed" ? "Stopped" : null),
    now,
    u.id,
  );
  const after = (await get<Row>("SELECT * FROM cashouts WHERE id = ?", u.id))!;
  if (after.status === "sent")
    await notify(uid, `cashout:${after.id}`, {
      title: `${Math.round(after.amount * 100) / 100} CKB cashed out`,
      body: "Sent to your address on CKB. A new payment channel opens by itself for your next payouts.",
      href: "/work",
    });
  return view(after);
}
