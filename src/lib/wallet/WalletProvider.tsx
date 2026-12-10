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

export type Wallet = {
  phase: WalletPhase;
  detail: string;
  pubkey?: string;
  received: number; // CKB held in the channel
  owed: number; // approved but not received yet
  payouts: Payout[] | null; // latest from the server
  /** Report now instead of waiting for the next tick; resolves with the payouts. */
  sync: () => Promise<Payout[] | null>;
};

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

type Report = { stage: "new" | "funding" | "opening" | "ready"; online: boolean; detail: string; received: number; owed: number; payouts: Payout[] };

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<WalletPhase>("starting");
  const [detail, setDetail] = useState("Starting your wallet");
  const [pubkey, setPubkey] = useState<string>();
  const [received, setReceived] = useState(0);
  const [owed, setOwed] = useState(0);
  const [payouts, setPayouts] = useState<Payout[] | null>(null);
  const report = useRef<(() => Promise<Payout[] | null>) | null>(null);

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
      stop.abort();
    };
  }, []);

  const sync = useCallback(async () => (report.current ? report.current().catch(() => null) : null), []);

  return <Ctx.Provider value={{ phase, detail, pubkey, received, owed, payouts, sync }}>{children}</Ctx.Provider>;
}
