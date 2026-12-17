import "server-only";
import { notify } from "./notify";
import { ccc } from "@ckb-ccc/core";
import { get, run } from "./db";
import { getStudy } from "./studies";
import { treasuryAddress } from "@/lib/fiber/treasury";
import { budgetOf } from "@/lib/types";

/*
  Funding a project: the researcher pays its budget (rewards for every place + the platform fee)
  on-chain to the GigEarn treasury, from JoyID or any CKB wallet. We never take the browser's word
  for it: the server reads the transaction from the chain and checks
    - it is committed (in a block),
    - its outputs pay the treasury at least the budget,
    - it hasn't already funded another project.
  Only then does the project go live. Testnet only.

  Each project asks for its own exact amount: the budget plus a tiny tag (under 0.001 CKB) made
  from the project ID. That ties a payment to one project, so nobody can claim someone else's
  transaction for theirs, and our own transactions (the treasury's change) never match.
*/

/** The exact amount in shannons this project must be funded with. */
export function fundingShannons(id: string, total: number): bigint {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const tag = BigInt(1 + (h % 99_999));
  return BigInt(Math.round(total * 100)) * 1_000_000n + tag;
}

const client = () => new ccc.ClientPublicTestnet({ url: process.env.CKB_RPC_URL || undefined });

export async function fundingRequest(owner: string, id: string) {
  const s = await getStudy(id);
  if (!s || s.owner !== owner) throw new Error("Not found");
  const b = budgetOf(s.reward, s.places);
  const exact = ccc.fixedPointToString(fundingShannons(s.id, b.total));
  return { ...b, exact, to: await treasuryAddress(), funded: s.funded, txHash: s.fundTx };
}

export type FundingResult = { state: "funded" } | { state: "waiting"; detail: string };

export async function checkFunding(owner: string, id: string, txHash: string): Promise<FundingResult> {
  const s = await getStudy(id);
  if (!s || s.owner !== owner) throw new Error("Not found");
  if (s.funded) return { state: "funded" };
  if (!/^0x[0-9a-f]{64}$/.test(txHash)) throw new Error("That doesn't look like a transaction ID (0x followed by 64 characters)");
  const used = await get<{ id: string }>("SELECT id FROM studies WHERE fund_tx = ?", txHash);
  if (used) throw new Error(`That payment already funded ${used.id}`);

  const c = client();
  const res = await c.getTransaction(txHash);
  if (!res || res.status === "unknown") return { state: "waiting", detail: "Waiting for the network to see your payment" };
  if (res.status === "rejected") throw new Error("The network rejected that transaction");
  if (res.status !== "committed") return { state: "waiting", detail: "Payment seen, waiting for it to be confirmed in a block" };

  const { script: treasury } = await ccc.Address.fromString(await treasuryAddress(), c);
  const need = fundingShannons(s.id, budgetOf(s.reward, s.places).total);
  const toUs = res.transaction.outputs.filter((o) => o.lock.eq(treasury));
  if (!toUs.some((o) => o.capacity === need)) {
    const sent = toUs.reduce((sum, o) => sum + o.capacity, 0n);
    throw new Error(
      sent
        ? `That payment sends ${ccc.fixedPointToString(sent)} CKB to GigEarn, but this project needs exactly ${ccc.fixedPointToString(need)} CKB`
        : "That transaction doesn't pay GigEarn",
    );
  }

  // who paid (the first input's owner): never the treasury itself, and where unused budget goes back
  const input = res.transaction.inputs[0];
  await input.completeExtraInfos(c);
  const payer = input.cellOutput?.lock;
  if (!payer) throw new Error("Couldn't read who sent that payment. Try again in a moment");
  if (payer.eq(treasury)) throw new Error("That transaction comes from GigEarn itself");
  const paid = need;
  const from = ccc.Address.fromScript(payer, c).toString();

  try {
    const r = await run(
      "UPDATE studies SET status = 'live', funded = 1, fund_tx = ?, fund_ckb = ?, fund_from = ?, funded_at = ? WHERE id = ? AND funded = 0",
      txHash,
      Number(paid) / 1e8,
      from,
      Date.now(),
      s.id,
    );
    if (r !== 1) return { state: "funded" };
  } catch {
    throw new Error("That payment already funded another project");
  }
  await notify(s.owner, `funded:${s.id}`, {
    title: "Your project is live",
    body: `Payment confirmed on CKB. “${s.title}” is open to workers. Share ${s.id} to get answers faster.`,
    href: `/studio/${s.id}`,
  });
  return { state: "funded" };
}
