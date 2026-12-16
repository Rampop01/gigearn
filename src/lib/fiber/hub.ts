import "server-only";

/*
  JSON-RPC client for the GigEarn hub node (fnn v0.10.1).
  Method names and params follow the official RPC reference:
  https://www.fiber.world/docs/api-reference
*/

const HUB = process.env.HUB_RPC_URL ?? "http://127.0.0.1:8227";
export const CKB = 100_000_000n; // shannons per CKB

let id = 0;
export async function hubRpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const res = await fetch(HUB, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Hub RPC ${method}: HTTP ${res.status}`);
  const body = (await res.json()) as { result?: T; error?: { message: string } };
  if (body.error) throw new Error(`Hub RPC ${method}: ${body.error.message}`);
  return body.result as T;
}

export const hex = (n: bigint) => `0x${n.toString(16)}`;

export type HubChannel = {
  channel_id: string;
  pubkey: string;
  is_public: boolean;
  is_one_way: boolean;
  is_acceptor: boolean;
  state: { state_name: string; state_flags?: unknown };
  local_balance: string;
  remote_balance: string;
};

export async function hubInfo() {
  return hubRpc<{ pubkey: string; channel_count: string; peers_count: string }>("node_info");
}

/** The hub's own on-chain address (the lock it funds channels from). */
export async function hubAddress(): Promise<string> {
  const { ccc } = await import("@ckb-ccc/core");
  const r = await hubRpc<{ default_funding_lock_script: { code_hash: string; hash_type: "type" | "data" | "data1" | "data2"; args: string } }>("node_info");
  const s = r.default_funding_lock_script;
  return ccc.Address.fromScript({ codeHash: s.code_hash, hashType: s.hash_type, args: s.args }, new ccc.ClientPublicTestnet()).toString();
}

/** The hub's WebSocket address that browser nodes dial. Set HUB_WS_ADDR when the hub is behind a TLS proxy. */
export function hubWsAddress(peerId: string) {
  return process.env.HUB_WS_ADDR ?? `/ip4/127.0.0.1/tcp/8228/ws/p2p/${peerId}`;
}

/** fnn reports states as "ChannelReady" or "CHANNEL_READY" depending on version: compare in one form. */
export const stateName = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase();

export async function listChannels(pubkey?: string) {
  const r = await hubRpc<{ channels: HubChannel[] }>("list_channels", [pubkey ? { pubkey } : {}]);
  return r.channels.map((c) => ({ ...c, state: { ...c.state, state_name: stateName(c.state.state_name) } }));
}

/** Open a private one-way channel from the hub to a worker: payouts can only flow hub -> worker. */
export async function openOneWayChannel(pubkey: string, fundingCkb: bigint) {
  return hubRpc<{ temporary_channel_id: string }>("open_channel", [
    { pubkey, funding_amount: hex(fundingCkb * CKB), public: false, one_way: true },
  ]);
}

/** Pubkeys of the nodes connected to the hub right now. */
export async function onlinePeers(): Promise<Set<string>> {
  const r = await hubRpc<{ peers: { pubkey: string }[] }>("list_peers");
  return new Set(r.peers.map((p) => p.pubkey));
}

/** Drop a channel that never finished opening (only allowed before it is ready). */
export async function abandonChannel(channel_id: string) {
  return hubRpc<null>("abandon_channel", [{ channel_id }]);
}

export type HubPayment = { payment_hash: string; status: string; failed_error?: string | null; fee?: string };

/** Keysend payout to a worker node (no invoice needed). */
export async function keysend(pubkey: string, shannons: bigint) {
  return hubRpc<HubPayment>("send_payment", [{ target_pubkey: pubkey, amount: hex(shannons), keysend: true }]);
}

export async function getPayment(payment_hash: string) {
  return hubRpc<HubPayment>("get_payment", [{ payment_hash }]);
}
