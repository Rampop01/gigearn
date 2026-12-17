import "server-only";
import { ccc } from "@ckb-ccc/core";

/*
  GigEarn treasury (Testnet): sends each new worker the CKB their node must lock as its
  channel reserve (~100 CKB, refundable to the worker when the channel closes).
*/

// One client for the life of the server: ccc's client remembers the cells our own transactions
// spent (and their change) until they're on chain, so back-to-back payments don't reuse inputs.
let treasurySigner: ccc.SignerCkbPrivateKey | undefined;
function signer() {
  const key = process.env.TREASURY_PRIVATE_KEY;
  if (!key) throw new Error("TREASURY_PRIVATE_KEY is not set");
  treasurySigner ??= new ccc.SignerCkbPrivateKey(new ccc.ClientPublicTestnet({ url: process.env.CKB_RPC_URL || undefined }), key);
  return treasurySigner;
}

/** Where researchers send project budgets. */
export async function treasuryAddress(): Promise<string> {
  return signer().getRecommendedAddress();
}

export async function treasuryStatus() {
  const s = signer();
  const address = await s.getRecommendedAddress();
  const balance = await s.getBalance();
  return { address, balanceCkb: Number(balance / 100_000_000n) };
}

/*
  How much a worker node needs on-chain before it can accept a channel:
  it locks 100 CKB as its reserve, and whatever is left must still form a valid
  change cell (a CKB cell needs ~61 CKB to exist). 103 CKB failed in testing with
  "can not create change cell, left capacity=2.99". 170 leaves room for change and fees.
*/
export const STARTER_TARGET_CKB = 170n;
const MIN_CELL_CKB = 62n;

export async function balanceOf(address: string): Promise<bigint> {
  const client = new ccc.ClientPublicTestnet({ url: process.env.CKB_RPC_URL || undefined });
  const { script } = await ccc.Address.fromString(address, client);
  return (await client.getBalanceSingle(script)) / 100_000_000n;
}

/** Top a worker node up to STARTER_TARGET_CKB. Returns null if it already has enough. */
export async function grantStarter(address: string): Promise<{ txHash: string; amount: bigint } | null> {
  const have = await balanceOf(address);
  if (have >= STARTER_TARGET_CKB - 5n) return null;
  let amount = STARTER_TARGET_CKB - have;
  if (amount < MIN_CELL_CKB) amount = MIN_CELL_CKB; // an output cell can't be smaller than this
  return { txHash: await grant(address, amount), amount };
}

/*
  Treasury payments go out one at a time, so each is built after the last one's spent cells are
  marked in the shared client (see signer()). If one still clashes ("PoolRejectedRBF", a double
  spend, or a node that hasn't seen our last change cell yet), wait for the next block and build
  it again from confirmed cells.
*/
let queue: Promise<unknown> = Promise.resolve();
const CLASH = /RBF|Duplicated|DoubleSpend|double spend|Resolve failed|Dead|Unknown\(OutPoint/i;
const BLOCK_WAIT_MS = 9_000;
const TRIES = 2;

/** Send `ckb` Testnet CKB (a whole number, or a decimal string like "13.2") to a ckt1 address. Returns the transaction hash. */
export function grant(address: string, ckb: bigint | string): Promise<string> {
  if (!address.startsWith("ckt1")) return Promise.reject(new Error("Testnet addresses only"));
  const run = queue.then(() => sendWithRetry(address, ckb));
  queue = run.catch(() => {});
  return run;
}

async function sendWithRetry(address: string, ckb: bigint | string): Promise<string> {
  for (let i = 1; ; i++) {
    const s = signer();
    const { script: lock } = await ccc.Address.fromString(address, s.client);
    try {
      const tx = ccc.Transaction.from({ outputs: [{ lock, capacity: ccc.fixedPointFrom(ckb.toString()) }] });
      await tx.completeInputsByCapacity(s);
      await tx.completeFeeBy(s, 1000);
      return await s.sendTransaction(tx);
    } catch (e) {
      if (i >= TRIES || !CLASH.test((e as Error).message)) throw e;
      // the public RPC is several nodes: one may not know a change cell we just made yet. Forget
      // what the client remembers and build again from cells the chain has confirmed.
      treasurySigner = undefined;
      await new Promise((r) => setTimeout(r, BLOCK_WAIT_MS));
    }
  }
}
