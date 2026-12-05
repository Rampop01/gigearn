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

export async function treasuryStatus() {
  const s = signer();
  const address = await s.getRecommendedAddress();
  const balance = await s.getBalance();
  return { address, balanceCkb: Number(balance / 100_000_000n) };
}

/** Send `ckb` Testnet CKB to a ckt1 address. Returns the transaction hash. */
export async function grant(address: string, ckb: bigint): Promise<string> {
  if (!address.startsWith("ckt1")) throw new Error("Testnet addresses only");
  const s = signer();
  const { script: lock } = await ccc.Address.fromString(address, s.client);
  const tx = ccc.Transaction.from({ outputs: [{ lock, capacity: ccc.fixedPointFrom(ckb.toString()) }] });
  await tx.completeInputsByCapacity(s);
  await tx.completeFeeBy(s, 1000);
  return s.sendTransaction(tx);
}
