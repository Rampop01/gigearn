"use client";

/*
  The worker's wallet: a Fiber node (WASM) running in this browser while the Earn pages are open.
  It connects to the GigEarn hub and reports to /api/wallet every few seconds. The server does
  the setup (starter CKB, then a one-way channel) and pays anything waiting. Testnet only.
*/
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { FiberBrowserNode } from "@fiber-pay/sdk/browser";
import { ccc } from "@ckb-ccc/core";
import { api } from "@/lib/client";
import { createTestnetFiberFactory } from "@/lib/fiber/testnet-factory";
import type { Payout } from "@/lib/types";

export type WalletPhase =
  | "starting" // loading the node
  | "other-tab" // another GigEarn tab is running it
  | "unsupported" // this browser can't run the node
  | "connecting" // node up, reaching the hub
  | "funding" // treasury sending starter CKB
  | "opening" // hub opening the channel
  | "ready"
  | "error";

export type CashStep = {
  stage: "closing" | "confirming" | "sending" | "done";
  detail: string;
  amount?: number;
  closeTx?: string;
  sendTx?: string;
};

export type Wallet = {
  phase: WalletPhase;
  detail: string;
  pubkey?: string;
  /** This node's own on-chain address (where the channel deposit sits between channels). */
  address?: string;
  received: number; // CKB held in the channel
  owed: number; // approved but not received yet
  /** CKB earned in this account's channels on other browsers; only those browsers can cash it out. */
  elsewhere: number;
  payouts: Payout[] | null; // latest from the server
  /** Report now instead of waiting for the next tick; resolves with the payouts. */
  sync: () => Promise<Payout[] | null>;
  /** CKB earned and still in the channel, as this browser's node sees it. */
  earnings: () => Promise<number>;
  /** Close the channel and send the earnings to `to`. Reports each step through `onStep`. */
  cashOut: (to: string, onStep: (s: CashStep) => void) => Promise<CashStep>;
};

/** A CKB cell needs 61 CKB to exist, so a transfer can't be smaller than this. */
export const MIN_CASHOUT_CKB = 62;
/** Left in the node's own wallet after a cash-out: enough for the next channel's deposit. */
const KEEP_SHANNONS = 162n * 100_000_000n;
const SHANNONS = 100_000_000;

const Ctx = createContext<Wallet | null>(null);
export const useWallet = () => useContext(Ctx);

const KEY = "gigearn.wallet.v1";
const OLD_LAB_KEY = "gigearn.lab.keys.v1";
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16)));

type Keys = { f: string; c: string; id: string };
function loadKeys(): Keys {
  const saved = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_LAB_KEY);
  if (saved) {
    localStorage.setItem(KEY, saved);
    return JSON.parse(saved) as Keys;
  }
  const k = { f: toHex(crypto.getRandomValues(new Uint8Array(32))), c: toHex(crypto.getRandomValues(new Uint8Array(32))), id: crypto.randomUUID() };
  localStorage.setItem(KEY, JSON.stringify(k));
  return k;
}

type NodeChannel = { channel_id: string; local_balance: string; state: { state_name: string } };
const isReady = (c: NodeChannel) => String(c.state.state_name).replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase() === "CHANNEL_READY";
/** The channel the hub pays this node through (one at a time; the fullest if there are more). */
function readyChannel(channels: NodeChannel[]): NodeChannel | undefined {
  return channels.filter(isReady).sort((a, b) => Number(BigInt(b.local_balance) - BigInt(a.local_balance)))[0];
}

type Report = { stage: "new" | "funding" | "opening" | "ready"; online: boolean; detail: string; received: number; owed: number; elsewhere?: number; payouts: Payout[] };

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<WalletPhase>("starting");
  const [detail, setDetail] = useState("Starting your wallet");
  const [pubkey, setPubkey] = useState<string>();
  const [received, setReceived] = useState(0);
  const [owed, setOwed] = useState(0);
  const [elsewhere, setElsewhere] = useState(0);
  const [payouts, setPayouts] = useState<Payout[] | null>(null);
  const report = useRef<(() => Promise<Payout[] | null>) | null>(null);
  const live = useRef<{ node: FiberBrowserNode; keys: Keys; address: string } | null>(null);
  const [address, setAddress] = useState<string>();

  useEffect(() => {
    // arrived by in-app navigation from a page without isolation: load this one fresh to get it
    if (!crossOriginIsolated && !sessionStorage.getItem("gigearn.isolationReload")) {
      sessionStorage.setItem("gigearn.isolationReload", "1");
      location.reload();
      return;
    }
    if (crossOriginIsolated) sessionStorage.removeItem("gigearn.isolationReload");
    if (!crossOriginIsolated || !("locks" in navigator)) {
      queueMicrotask(() => {
        setPhase("unsupported");
        setDetail("This browser can't run the wallet. Try a recent Chrome, Edge or Firefox");
      });
      return;
    }
    const stop = new AbortController();
    let node: FiberBrowserNode | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const otherTab = setTimeout(() => {
      setPhase("other-tab");
      setDetail("Your wallet is running in another GigEarn tab");
    }, 1500);

    // only one tab may run the node: the keys and its storage are shared
    navigator.locks
      .request("gigearn-wallet", { signal: stop.signal }, async () => {
        clearTimeout(otherTab);
        if (stop.signal.aborted) return;
        setPhase("starting");
        setDetail("Starting your wallet");
        try {
          const keys = loadKeys();
          const { FiberBrowserNode, RawKeyCredentialProvider } = await import("@fiber-pay/sdk/browser");
          const n = new FiberBrowserNode({
            wasmFactory: await createTestnetFiberFactory(),
            network: "testnet",
            credential: new RawKeyCredentialProvider(fromHex(keys.f), fromHex(keys.c), keys.id),
            nodeConfig: { bootnodes: [], logLevel: "error" },
          });
          await n.start();
          node = n;
          const info = await n.nodeInfo();
          const s = info.default_funding_lock_script as unknown as { code_hash: string; hash_type: "type"; args: string };
          const address = ccc.Address.fromScript({ codeHash: s.code_hash, hashType: s.hash_type, args: s.args }, new ccc.ClientPublicTestnet()).toString();
          setPubkey(info.pubkey);
          setAddress(address);
          live.current = { node: n, keys, address };
          setPhase("connecting");
          setDetail("Connecting to the payout hub");
          const hub = await api<{ pubkey: string; address: string }>("/api/hub");

          const connect = async () => {
            const peers = await n.listPeers();
            if (!peers.peers.some((p) => p.pubkey === hub.pubkey)) await n.connectPeer({ address: hub.address, pubkey: hub.pubkey as `0x${string}` });
          };

          report.current = async () => {
            await connect().catch(() => {});
            const r = await api<Report>("/api/wallet", { body: { pubkey: info.pubkey, address } });
            setPhase(!r.online ? "connecting" : r.stage === "new" ? "funding" : r.stage);
            setDetail(r.detail);
            setReceived(r.received);
            setOwed(r.owed);
            setElsewhere(r.elsewhere ?? 0);
            setPayouts(r.payouts);
            return r.payouts;
          };

          const tick = async () => {
            let ready = false;
            try {
              await report.current?.();
              ready = (await n.listChannels({})).channels.some((c) => String(c.state.state_name).replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase() === "CHANNEL_READY");
            } catch (e) {
              setDetail((e as Error).message);
            }
            if (!stop.signal.aborted) timer = setTimeout(tick, ready ? 12_000 : 4_000);
          };
          await tick();
        } catch (e) {
          if (!stop.signal.aborted) {
            setPhase("error");
            setDetail((e as Error).message);
          }
        }
        // hold the lock (and the node) until the Earn pages close
        await new Promise<void>((resolve) => stop.signal.addEventListener("abort", () => resolve()));
        await node?.stop().catch(() => {});
      })
      .catch(() => {}); // aborted while waiting for the lock

    return () => {
      clearTimeout(otherTab);
      clearTimeout(timer);
      report.current = null;
      live.current = null;
      stop.abort();
    };
  }, []);

  const sync = useCallback(async () => (report.current ? report.current().catch(() => null) : null), []);

  const earnings = useCallback(async () => {
    const ch = live.current && readyChannel((await live.current.node.listChannels({})).channels);
    return ch ? Number(BigInt(ch.local_balance)) / SHANNONS : 0;
  }, []);

  const cashOut = useCallback(async (to: string, onStep: (s: CashStep) => void): Promise<CashStep> => {
    const l = live.current;
    if (!l) throw new Error("Your wallet isn't running. Open the Earn page and wait for it to be ready");
    const client = new ccc.ClientPublicTestnet();
    if (!to.startsWith("ckt1")) throw new Error("Paste a CKB testnet address (it starts with ckt1)");
    const dest = await ccc.Address.fromString(to.trim(), client).catch(() => {
      throw new Error("That isn't a valid CKB testnet address");
    });
    // the node's on-chain wallet is the secp256k1 address of its CKB key: check before touching the channel
    const signer = new ccc.SignerCkbPrivateKey(client, `0x${l.keys.c}`);
    if ((await signer.getRecommendedAddress()) !== l.address) throw new Error("This wallet can't send on-chain from this browser");
    const own = (await ccc.Address.fromString(l.address, client)).script;
    if (dest.script.eq(own)) throw new Error("That's your GigEarn wallet's own address. Paste an address of yours outside GigEarn");

    const ch = readyChannel((await l.node.listChannels({})).channels);
    if (!ch) throw new Error("Your channel isn't ready, so there's nothing to cash out yet");
    const earned = BigInt(ch.local_balance);
    if (earned < BigInt(MIN_CASHOUT_CKB * SHANNONS)) {
      throw new Error(`You can cash out from ${MIN_CASHOUT_CKB} CKB. A CKB transfer can't be smaller than about 61 CKB`);
    }
    const { cashout } = await api<{ cashout: { id: string } }>("/api/wallet/cashout", {
      body: { channelId: ch.channel_id, to: dest.toString(), amount: Number(earned) / SHANNONS },
    });
    const report = (b: Record<string, unknown>) => api("/api/wallet/cashout", { body: { id: cashout.id, ...b } }).catch(() => {});

    try {
      // 1. close the channel: what's in it lands in the node's own wallet
      onStep({ stage: "closing", detail: "Closing your payment channel" });
      await l.node.shutdownChannel({
        channel_id: ch.channel_id as `0x${string}`,
        close_script: { code_hash: own.codeHash, hash_type: own.hashType, args: own.args } as never,
      });
      let closeTx: string | undefined;
      for (let i = 0; i < 90 && !closeTx; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const c = (await l.node.listChannels({ include_closed: true })).channels.find((x) => x.channel_id === ch.channel_id);
        closeTx = c?.shutdown_transaction_hash ?? undefined;
      }
      if (!closeTx) throw new Error("The hub didn't agree to close the channel. Try again in a minute");
      await report({ closeTx });

      // 2. wait for the closing transaction to be in a block
      onStep({ stage: "confirming", detail: "Waiting for the closing transaction to confirm", closeTx });
      for (let i = 0; ; i++) {
        const t = await client.getTransaction(closeTx);
        if (t?.status === "committed") break;
        if (i > 150) throw new Error("The closing transaction is taking long to confirm. Your CKB is safe in your GigEarn wallet");
        await new Promise((r) => setTimeout(r, 2000));
      }

      // 3. send the earnings, keep the deposit for the next channel
      const balance = await client.getBalanceSingle(own);
      const amount = earned < balance - KEEP_SHANNONS ? earned : balance - KEEP_SHANNONS;
      if (amount < BigInt(61 * SHANNONS)) throw new Error("Not enough arrived to send. Your CKB is safe in your GigEarn wallet");
      onStep({ stage: "sending", detail: "Sending your earnings", closeTx, amount: Number(amount) / SHANNONS });
      await report({ status: "sending", amount: Number(amount) / SHANNONS });
      const tx = ccc.Transaction.from({ outputs: [{ lock: dest.script, capacity: amount }] });
      await tx.completeInputsByCapacity(signer);
      await tx.completeFeeBy(signer, 1000);
      const sendTx = await signer.sendTransaction(tx);
      await report({ status: "sent", sendTx });
      const done: CashStep = { stage: "done", detail: "Sent", amount: Number(amount) / SHANNONS, closeTx, sendTx };
      onStep(done);
      return done;
    } catch (e) {
      await report({ status: "failed", error: (e as Error).message });
      throw e;
    }
  }, []);

  return (
    <Ctx.Provider value={{ phase, detail, pubkey, address, received, owed, elsewhere, payouts, sync, earnings, cashOut }}>{children}</Ctx.Provider>
  );
}
