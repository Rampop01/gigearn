"use client";

import { useEffect, useRef } from "react";
import { drawRow } from "@/lib/weave";

export type ClothPayout = { id: string; amount: number; dye: string };

const rowsFor = (amount: number) =>
  Math.max(2, Math.min(10, Math.round(amount / 2)));

/**
 * A worker's earnings, woven. Newest payout at the top; each payout weaves
 * rows in its study's dye. `weaveId` animates that payout being woven in.
 */
export default function Cloth({
  payouts,
  weaveId,
  height = 260,
  scale = 1,
  onSelect,
  className = "",
  vignette = true,
}: {
  payouts: ClothPayout[];
  weaveId?: string | null;
  height?: number;
  scale?: number;
  onSelect?: (p: ClothPayout) => void;
  className?: string;
  /** Fade the bottom edge into the page. Off when the cloth is a background. */
  vignette?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const bands = useRef<{ id: string; y0: number; y1: number }[]>([]);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;
    const start = performance.now();
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    function draw(now: number) {
      const rect = canvas.getBoundingClientRect();
      const W = rect.width;
      const H = height;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(W * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const cw = 10 * scale;
      const rh = 7 * scale;
      const cols = Math.ceil(W / cw);

      // warp ground
      ctx.fillStyle = "#0c0c0f";
      ctx.fillRect(0, 0, W, H);

      let y = 0;
      let r = 0;
      const out: { id: string; y0: number; y1: number }[] = [];
      const weaving =
        weaveId && !reduce ? Math.min(1, (now - start) / 1600) : 1;
      for (let pi = 0; pi < payouts.length && y < H; pi++) {
        const p = payouts[pi];
        const k = rowsFor(p.amount);
        const y0 = y;
        const isNew = p.id === weaveId;
        for (let j = 0; j < k && y < H; j++) {
          // newest rows weave in top-down, each crossing left->right
          let upTo = cols;
          if (isNew) {
            const rowP = weaving * k - j;
            if (rowP <= 0) upTo = 0;
            else if (rowP < 1) upTo = Math.floor(rowP * cols);
          }
          drawRow(ctx, r, y, cols, cw, rh, p.dye, pi, 0, upTo);
          if (isNew && upTo > 0 && upTo < cols) {
            // shuttle spark
            const sx = upTo * cw;
            const g = ctx.createRadialGradient(
              sx,
              y + rh / 2,
              0,
              sx,
              y + rh / 2,
              26,
            );
            g.addColorStop(0, "rgba(255,255,255,0.95)");
            g.addColorStop(0.3, p.dye);
            g.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = g;
            ctx.fillRect(sx - 26, y + rh / 2 - 26, 52, 52);
          }
          y += rh;
          r++;
        }
        // selvedge line between payouts
        ctx.fillStyle = "rgba(5,5,6,0.55)";
        ctx.fillRect(0, y, W, 1);
        out.push({ id: p.id, y0, y1: y });
        y += 1;
      }
      // the unwoven warp below the cloth
      if (y < H) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle =
            c % 12 === 0 ? "rgba(244,234,213,0.25)" : "rgba(150,150,170,0.35)";
          ctx.fillRect(c * cw + cw * 0.35, y, cw * 0.3, H - y);
        }
      }
      if (H - y > 70) {
        ctx.font = "600 11px ui-monospace, monospace";
        ctx.fillStyle = "rgba(244,234,213,0.4)";
        ctx.textAlign = "center";
        ctx.fillText(
          "NEXT BAND WEAVES HERE",
          W / 2,
          y + Math.min(60, (H - y) / 2),
        );
        ctx.textAlign = "start";
      }
      // soft vignette
      if (vignette) {
        const v = ctx.createLinearGradient(0, H * 0.6, 0, H);
        v.addColorStop(0, "rgba(12,12,15,0)");
        v.addColorStop(1, "rgba(12,12,15,0.95)");
        ctx.fillStyle = v;
        ctx.fillRect(0, H * 0.6, W, H * 0.4);
      }
      bands.current = out;
      if (weaving < 1) raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    });
    ro.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [payouts, weaveId, height, scale, vignette]);

  return (
    <canvas
      ref={ref}
      className={`block w-full cursor-pointer ${className}`}
      style={{ height }}
      role="img"
      aria-label={`Earnings cloth: ${payouts.length} payouts woven`}
      onClick={(e) => {
        if (!onSelect) return;
        const r = e.currentTarget.getBoundingClientRect();
        const y = e.clientY - r.top;
        const hit = bands.current.find((b) => y >= b.y0 && y <= b.y1);
        const p = hit && payouts.find((x) => x.id === hit.id);
        if (p) onSelect(p);
      }}
    />
  );
}
