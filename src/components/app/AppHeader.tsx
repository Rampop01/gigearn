"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import AccountChip from "./AccountChip";
import Bell from "./Bell";
import ThemeToggle from "./ThemeToggle";

/** Top bar for the app: logo, Earn / Research switch, Testnet badge. */
export default function AppHeader({ right }: { right?: React.ReactNode }) {
  const path = usePathname();
  const research = path.startsWith("/studio");
  return (
    <header className="flex items-center justify-between gap-3">
      <Link href="/" aria-label="GigEarn home">
        <Logo className="[&>span]:hidden sm:[&>span]:inline" />
      </Link>
      <nav className="relative flex rounded-full border border-cream/10 bg-night/80 p-1 text-sm font-semibold">
        <span
          className="absolute inset-y-1 w-[calc(50%-4px)] rounded-full transition-all duration-500 ease-[cubic-bezier(.2,.8,.2,1)]"
          style={{ left: research ? "calc(50% + 0px)" : "4px", background: "#f5b700" }}
        />
        <Link href="/work" className={`relative z-10 w-20 rounded-full py-1.5 text-center transition sm:w-24 ${research ? "text-cream/70" : "text-ink"}`}>
          Earn
        </Link>
        <Link href="/studio" className={`relative z-10 w-20 rounded-full py-1.5 text-center transition sm:w-24 ${research ? "text-ink" : "text-cream/70"}`}>
          Research
        </Link>
      </nav>
      <div className="flex items-center gap-1.5 sm:gap-2">
        <span className="hidden rounded-full border border-gold/30 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-gold sm:inline-block">
          Testnet
        </span>
        <Link href="/try" className="hidden rounded-full border border-gold/40 px-3 py-1 text-xs font-semibold text-gold transition hover:bg-gold/10 lg:inline-block">
          Try it
        </Link>
        {right}
        <ThemeToggle />
        <Bell />
        <AccountChip />
      </div>
    </header>
  );
}
