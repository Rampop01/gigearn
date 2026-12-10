import { WalletProvider } from "@/lib/wallet/WalletProvider";

/** The Earn pages share one wallet: the worker's Fiber node keeps running between them. */
export default function WorkLayout({ children }: { children: React.ReactNode }) {
  return <WalletProvider>{children}</WalletProvider>;
}
