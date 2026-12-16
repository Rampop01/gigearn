import "server-only";
import { ccc } from "@ckb-ccc/core";

/*
  GigEarn treasury (Testnet): sends each new worker the CKB their node must lock as its
  channel reserve (~100 CKB, refundable to the worker when the channel closes).
*/

function signer() {
  const key = process.env.TREASURY_PRIVATE_KEY;
  if (!key) throw new Error("TREASURY_PRIVATE_KEY is not set");
  const client = new ccc.ClientPublicTestnet({ url: process.env.CKB_RPC_URL || undefined });
  return new ccc.SignerCkbPrivateKey(client, key);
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

/** Send `ckb` Testnet CKB (a whole number, or a decimal string like "13.2") to a ckt1 address. Returns the transaction hash. */
export async function grant(address: string, ckb: bigint | string): Promise<string> {
  if (!address.startsWith("ckt1")) throw new Error("Testnet addresses only");
  const s = signer();
  const { script: lock } = await ccc.Address.fromString(address, s.client);
  const tx = ccc.Transaction.from({ outputs: [{ lock, capacity: ccc.fixedPointFrom(ckb.toString()) }] });
  await tx.completeInputsByCapacity(s);
  await tx.completeFeeBy(s, 1000);
  return s.sendTransaction(tx);
}
