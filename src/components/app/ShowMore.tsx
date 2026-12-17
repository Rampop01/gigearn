"use client";

import { useState } from "react";

/** The first `size` items of a list, and a way to reveal the next `size`. */
export function usePaged<T>(items: T[], size: number) {
  const [count, setCount] = useState(size);
  return {
    shown: items.slice(0, count),
    rest: Math.max(0, items.length - count),
    more: () => setCount((c) => c + size),
    less: count > size ? () => setCount(size) : undefined,
  };
}

/** "Show 6 more · 14 left" under a list; nothing once everything is shown. */
export default function ShowMore({ rest, size, more, less, noun = "more" }: { rest: number; size: number; more: () => void; less?: () => void; noun?: string }) {
  if (!rest && !less) return null;
  return (
    <div className="mt-4 flex items-center justify-center gap-3">
      {rest > 0 && (
        <button onClick={more} className="rounded-full border border-cream/15 bg-night/60 px-5 py-2.5 text-sm font-semibold transition hover:border-gold/60">
          Show {Math.min(size, rest)} {noun}
          <span className="ml-2 font-normal text-cream-dim">· {rest} left</span>
        </button>
      )}
      {less && (
        <button onClick={less} className="px-3 py-2.5 text-sm text-cream-dim hover:text-cream">
          Show less
        </button>
      )}
    </div>
  );
}
