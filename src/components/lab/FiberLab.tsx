"use client";

/*
  Fiber lab (development only): proves the GigEarn payout path end to end.
  1. Start a Fiber WASM node in this browser.  2. Connect it to the GigEarn hub.
  3. Treasury sends starter CKB (the node's refundable channel reserve).
  4. Hub opens a one-way channel to this node.  5. Hub pays this node; we time it.
*/
import { useEffect, useRef, useState } from "react";
import type { FiberBrowserNode } from "@fiber-pay/sdk/browser";
import { ccc } from "@ckb-ccc/core";
import { createTestnetFiberFactory } from "@/lib/fiber/testnet-factory";

const KEY = "gigearn.lab.keys.v1";
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16)));

type Ch = { channel_id: string; state: { state_name: string }; local_balance: string; remote_balance: string; is_one_way: boolean };

export default function FiberLab() {
  const node = useRef<FiberBrowserNode | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [pubkey, setPubkey] = useState("");
  const [address, setAddress] = useState("");
  const [balance, setBalance] = useState<number | null>(null);
  const [channels, setChannels] = useState<Ch[]>([]);
  const [hub, setHub] = useState<{ pubkey: string; address: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const add = (s: string) => setLog((l) => [`${new Date().toLocaleTimeString()}  ${s}`, ...l].slice(0, 80));

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      add(`✕ ${label}: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    const n = node.current;
    if (!n) return;
    const r = await n.listChannels({});
    setChannels(r.channels as unknown as Ch[]);
    if (address) {
      const client = new ccc.ClientPublicTestnet();
      const { script } = await ccc.Address.fromString(address, client);
      setBalance(Number((await client.getBalanceSingle(script)) / 100_000_000n));
    }
  }

  useEffect(() => {
    const id = setInterval(() => void refresh().catch(() => {}), 4000);
    return () => clearInterval(id);
  });

  const start = () =>
    run("start", async () => {
      if (!crossOriginIsolated) throw new Error("Page is not cross-origin isolated (COOP/COEP headers missing)");
      let keys = JSON.parse(localStorage.getItem(KEY) ?? "null") as { f: string; c: string; id: string } | null;
      if (!keys) {
        keys = { f: toHex(crypto.getRandomValues(new Uint8Array(32))), c: toHex(crypto.getRandomValues(new Uint8Array(32))), id: crypto.randomUUID() };
        localStorage.setItem(KEY, JSON.stringify(keys));
      }
      const { FiberBrowserNode, RawKeyCredentialProvider } = await import("@fiber-pay/sdk/browser");
      const n = new FiberBrowserNode({
        wasmFactory: await createTestnetFiberFactory(),
        network: "testnet",
        credential: new RawKeyCredentialProvider(fromHex(keys.f), fromHex(keys.c), keys.id),
        nodeConfig: { bootnodes: [], logLevel: "info" },
      });
      add("starting WASM node…");
      await n.start();
      node.current = n;
      const info = await n.nodeInfo();
      setPubkey(info.pubkey);
      const s = info.default_funding_lock_script as unknown as { code_hash: string; hash_type: "type"; args: string };
      const addr = ccc.Address.fromScript(
        { codeHash: s.code_hash, hashType: s.hash_type, args: s.args },
        new ccc.ClientPublicTestnet(),
      ).toString();
      setAddress(addr);
      add(`node running · ${info.pubkey.slice(0, 12)}… · auto-accept ${parseInt(info.auto_accept_channel_ckb_funding_amount, 16) / 1e8} CKB`);
      const h = (await (await fetch("/api/hub")).json()) as { pubkey: string; address: string };
      setHub(h);
      add(`connecting to hub ${h.address}`);
      await n.connectPeer({ address: h.address, pubkey: h.pubkey as `0x${string}` });
      const peers = await n.listPeers();
      add(`peers: ${peers.peers.length}`);
    });

  const getStarter = () =>
    run("starter CKB", async () => {
      const r = (await (await fetch("/api/treasury/grant", { method: "POST", body: JSON.stringify({ address }) })).json()) as {
        txHash?: string | null;
        error?: string;
      };
      if (r.error) throw new Error(r.error);
      add(r.txHash ? `starter CKB sent · tx ${r.txHash.slice(0, 14)}… (wait ~10-30 s for confirmation)` : "node already has enough starter CKB");
    });

  const openChannel = () =>
    run("open channel", async () => {
      const r = (await (await fetch("/api/hub/channel", { method: "POST", body: JSON.stringify({ pubkey }) })).json()) as {
        temporary_channel_id?: string;
        error?: string;
      };
      if (r.error) throw new Error(r.error);
      add(`hub opening one-way channel · temp id ${r.temporary_channel_id?.slice(0, 14)}…`);
    });

  const pay = () =>
    run("pay", async () => {
      const t0 = performance.now();
      const r = (await (await fetch("/api/hub/pay", { method: "POST", body: JSON.stringify({ pubkey, ckb: 1 }) })).json()) as {
        status?: string;
        payment_hash?: string;
        ms?: number;
        error?: string;
        failed_error?: string;
      };
      if (r.error) throw new Error(r.error);
      const total = Math.round(performance.now() - t0);
      add(`payment ${r.status} · ${r.payment_hash?.slice(0, 14)}… · hub ${r.ms} ms · round trip ${total} ms ${r.failed_error ?? ""}`);
      await refresh();
    });

  const ready = channels.find((c) => c.state.state_name === "ChannelReady" || c.state.state_name === "CHANNEL_READY");

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8 font-mono text-sm">
      <h1 className="font-display text-3xl font-extrabold">Fiber lab</h1>
      <p className="mt-1 text-cream-dim">Hub → browser one-way payout test · Testnet only · dev only</p>
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <button disabled={busy || !!pubkey} onClick={start} className="rounded-xl bg-cream px-4 py-3 font-bold text-ink disabled:opacity-40">1 · Start node + connect hub</button>
        <button disabled={busy || !address} onClick={getStarter} className="rounded-xl bg-cream px-4 py-3 font-bold text-ink disabled:opacity-40">2 · Get starter CKB</button>
        <button disabled={busy || !pubkey || (balance ?? 0) < 160} onClick={openChannel} className="rounded-xl bg-cream px-4 py-3 font-bold text-ink disabled:opacity-40">3 · Hub opens one-way channel</button>
        <button disabled={busy || !ready} onClick={pay} className="rounded-xl bg-gold px-4 py-3 font-bold text-ink disabled:opacity-40">4 · Hub pays 1 CKB</button>
      </div>
      <dl className="panel mt-6 space-y-1 rounded-2xl p-4 break-all">
        <div>pubkey: {pubkey || "-"}</div>
        <div>address: {address || "-"}</div>
        <div>on-chain: {balance ?? "-"} CKB</div>
        <div>hub: {hub?.pubkey ?? "-"}</div>
        {channels.map((c) => (
          <div key={c.channel_id} className="text-gold">
            channel {c.channel_id.slice(0, 12)}… {c.state.state_name} {c.is_one_way ? "one-way" : ""} · mine {parseInt(c.local_balance, 16) / 1e8} · hub {parseInt(c.remote_balance, 16) / 1e8}
          </div>
        ))}
      </dl>
      <pre className="mt-6 max-h-96 overflow-auto whitespace-pre-wrap rounded-2xl bg-night p-4 text-xs text-cream/80">{log.join("\n")}</pre>
    </main>
  );
}
