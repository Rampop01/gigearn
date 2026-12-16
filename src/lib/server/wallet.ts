import "server-only";
import { all, get, run } from "./db";
import { CKB, abandonChannel, hubAddress, listChannels, onlinePeers, openOneWayChannel, type HubChannel } from "@/lib/fiber/hub";
import { STARTER_TARGET_CKB, balanceOf, grant, grantStarter } from "@/lib/fiber/treasury";
import { activeCashout } from "./cashout";

/*
  A worker's wallet is the Fiber node running in their browser. Before the hub can pay it,
  three things happen once per worker:
    1. funding  - the treasury sends starter CKB on-chain (the node locks 100 CKB as its channel reserve)
    2. opening  - the hub opens a one-way channel to the node
    3. ready    - the channel is CHANNEL_READY, payouts go over it as keysend payments
  advance() looks at the real state on the hub and on-chain and takes the next step. It is
  safe to call often: the browser calls it every few seconds while it is open.
*/

export type Stage = "new" | "funding" | "opening" | "ready";

export type WalletState = {
  stage: Stage;
  online: boolean; // the browser node is connected to the hub
  float: number; // CKB the hub can still send over this worker's channel
  received: number; // CKB the worker holds in the channel
  detail: string;
};

type Row = { uid: string; pubkey: string; address: string; stage: Stage; starter_at: number | null; opened_at: number | null };

/** The hub puts this much into each new channel on top of its own 100 CKB reserve. */
const CHANNEL_FLOAT_CKB = 500n;
const HUB_RESERVE_CKB = 100n;
const NEEDS_ON_CHAIN = STARTER_TARGET_CKB - 10n;
const STARTER_RETRY_MS = 3 * 60_000;
const OPEN_TIMEOUT_MS = 8 * 60_000;
/*
  Researchers' payments land in the treasury; channels are funded from the hub's own wallet.
  When the hub is too low to open the next channel, the treasury tops it up (at most once per
  few minutes, while the last top-up confirms).
*/
const HUB_MIN_CKB = 700n; // one channel (600) plus room for fees and change
const HUB_TOP_UP_CKB = 3000n;
const TOP_UP_WAIT_MS = 4 * 60_000;
let lastTopUp = 0;

async function hubCanOpen(): Promise<boolean> {
  const address = await hubAddress();
  if ((await balanceOf(address)) >= HUB_MIN_CKB) return true;
  if (Date.now() - lastTopUp > TOP_UP_WAIT_MS) {
    lastTopUp = Date.now();
    const tx = await grant(address, HUB_TOP_UP_CKB).catch((e) => {
      lastTopUp = 0;
      throw new Error(`The payout hub is low and the treasury couldn't top it up: ${(e as Error).message}`);
    });
    console.log(`hub topped up with ${HUB_TOP_UP_CKB} CKB from the treasury: ${tx}`);
  }
  return false;
}

/** A cap on starter grants so a script can't drain the treasury. */
const GRANTS_PER_HOUR = 40;

const PENDING = new Set(["NEGOTIATING_FUNDING", "COLLABORATING_FUNDING_TX", "SIGNING_COMMITMENT", "AWAITING_TX_SIGNATURES", "AWAITING_CHANNEL_READY"]);
const ckb = (hexShannons: string) => Number(BigInt(hexShannons)) / Number(CKB);

export async function walletOf(uid: string): Promise<Row | null> {
  return (await get<Row>("SELECT * FROM wallets WHERE uid = ?", uid)) ?? null;
}

/** Link this browser's node to the user. A browser keeps one node, so this rarely changes. */
export async function registerWallet(uid: string, pubkey: string, address: string): Promise<Row> {
  if (!/^0[23][0-9a-f]{64}$/i.test(pubkey)) throw new Error("Invalid node pubkey");
  if (!/^ckt1[0-9a-z]{40,120}$/.test(address)) throw new Error("Testnet address required");
  const owner = await get<{ uid: string }>("SELECT uid FROM wallets WHERE pubkey = ?", pubkey);
  if (owner && owner.uid !== uid) throw new Error("This node belongs to another account");
  await run(
    "INSERT INTO wallet_nodes (pubkey, uid, seen_at) VALUES (?, ?, ?) ON CONFLICT (pubkey) DO UPDATE SET uid = EXCLUDED.uid, seen_at = EXCLUDED.seen_at",
    pubkey,
    uid,
    Date.now(),
  );
  const cur = await walletOf(uid);
  if (!cur) {
    await run("INSERT INTO wallets (uid, pubkey, address, stage, updated_at) VALUES (?, ?, ?, 'new', ?) ON CONFLICT DO NOTHING", uid, pubkey, address, Date.now());
  } else if (cur.pubkey !== pubkey || cur.address !== address) {
    // the browser storage was reset and a new node was made: start over for it
    await run(
      "UPDATE wallets SET pubkey = ?, address = ?, stage = 'new', starter_at = NULL, starter_tx = NULL, opened_at = NULL, updated_at = ? WHERE uid = ?",
      pubkey,
      address,
      Date.now(),
      uid,
    );
  }
  return (await walletOf(uid))!;
}

/**
 * CKB this user earned in channels of their other browsers (another device, or this one before
 * its storage was cleared). Only that browser's node can cash it out.
 */
export async function elsewhere(uid: string): Promise<number> {
  const cur = await walletOf(uid);
  const others = await all<{ pubkey: string }>("SELECT pubkey FROM wallet_nodes WHERE uid = ? AND pubkey <> ?", uid, cur?.pubkey ?? "");
  if (!others.length) return 0;
  const mine = new Set(others.map((o) => o.pubkey));
  const channels = await listChannels();
  const total = channels
    .filter((c) => mine.has(c.pubkey) && c.state.state_name === "CHANNEL_READY")
    .reduce((s, c) => s + ckb(c.remote_balance), 0);
  return Math.floor(total * 100) / 100;
}

async function setStage(uid: string, stage: Stage, extra: Partial<Pick<Row, "starter_at" | "opened_at">> & { starter_tx?: string } = {}) {
  const sets = ["stage = ?", "updated_at = ?"];
  const vals: (string | number)[] = [stage, Date.now()];
  for (const [k, v] of Object.entries(extra)) {
    sets.push(`${k} = ?`);
    vals.push(v as string | number);
  }
  await run(`UPDATE wallets SET ${sets.join(", ")} WHERE uid = ?`, ...vals, uid);
}

/** The ready channel the hub can pay this worker through, with the most left in it. */
export function bestChannel(channels: HubChannel[]): HubChannel | undefined {
  return channels
    .filter((c) => c.state.state_name === "CHANNEL_READY" && c.is_one_way && !c.is_acceptor)
    .sort((a, b) => ckb(b.local_balance) - ckb(a.local_balance))[0];
}

// one advance at a time per worker, so two polls can't both open a channel
const running = new Map<string, Promise<WalletState>>();

export function advance(uid: string, need = 0): Promise<WalletState> {
  const cur = running.get(uid);
  if (cur) return cur;
  const p = step(uid, need).finally(() => running.delete(uid));
  running.set(uid, p);
  return p;
}

async function step(uid: string, need: number): Promise<WalletState> {
  const w = await walletOf(uid);
  if (!w) return { stage: "new", online: false, float: 0, received: 0, detail: "No wallet yet" };
  const [channels, peers] = await Promise.all([listChannels(w.pubkey), onlinePeers()]);
  const online = peers.has(w.pubkey);
  const best = bestChannel(channels);
  const float = best ? ckb(best.local_balance) : 0;
  const received = channels.filter((c) => c.state.state_name === "CHANNEL_READY").reduce((s, c) => s + ckb(c.remote_balance), 0);
  const state = (stage: Stage, detail: string): WalletState => ({ stage, online, float, received, detail });

  // the browser is cashing out: its node's coins are moving, so don't start a channel with them
  const co = await activeCashout(uid);
  if (co) return state(best ? "ready" : w.stage, co.status === "closing" ? "Closing your channel to cash out" : "Sending your earnings to your address");

  // 1. ready: a channel with enough left in it for what we owe
  if (best && float >= Math.max(need, 1)) {
    if (w.stage !== "ready") await setStage(uid, "ready");
    return state("ready", online ? "Ready to be paid" : "Offline. Payouts wait until GigEarn is open");
  }

  // 2. a channel is on its way
  const pending = channels.filter((c) => PENDING.has(c.state.state_name));
  if (pending.length) {
    const stale = w.opened_at !== null && Date.now() - w.opened_at > OPEN_TIMEOUT_MS;
    if (!stale) {
      if (w.stage !== "opening") await setStage(uid, "opening");
      return state("opening", "Opening your payment channel");
    }
    // stuck (usually the browser closed mid-way): drop it and try again below
    for (const c of pending) await abandonChannel(c.channel_id).catch(() => {});
  }

  // everything from here needs the node to be online
  if (!online) return state(w.stage === "ready" ? "ready" : w.stage, "Waiting for your wallet to connect");

  // 3. the node needs starter CKB on-chain before it can accept a channel
  const have = await balanceOf(w.address);
  if (have < NEEDS_ON_CHAIN) {
    const recent = w.starter_at !== null && Date.now() - w.starter_at < STARTER_RETRY_MS;
    if (recent) return state("funding", "Starter CKB sent, waiting for the block to confirm");
    const hour = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM wallets WHERE starter_at > ?", Date.now() - 3_600_000))?.n ?? 0;
    if (hour >= GRANTS_PER_HOUR) return state("funding", "Lots of new workers right now. Setup will continue shortly");
    const g = await grantStarter(w.address);
    await setStage(uid, "funding", { starter_at: Date.now(), ...(g ? { starter_tx: g.txHash } : {}) });
    return state("funding", "Starter CKB sent, waiting for the block to confirm");
  }

  // 4. funded and online: the hub opens the channel, once it has the CKB to
  if (!(await hubCanOpen())) return state("opening", "Topping up the payout hub, one moment");
  await openOneWayChannel(w.pubkey, HUB_RESERVE_CKB + CHANNEL_FLOAT_CKB);
  await setStage(uid, "opening", { opened_at: Date.now() });
  return state("opening", "Opening your payment channel");
}
