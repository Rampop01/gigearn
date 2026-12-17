"use client";

import { useEffect, useRef } from "react";
import { DYES, FOOTER_DYES, drawRow, shade, warpColor } from "@/lib/weave";

// Rows follow the footer stripe's rhythm: a wide gold band, then green, madder and a cream accent.
const ROW_SEQUENCE = [
  ...Array(5).fill(DYES.gold),
  ...Array(2).fill(DYES.green),
  ...Array(2).fill(DYES.madder),
  DYES.cream,
] as string[];

/** Canvas colours for each theme (a canvas can't read CSS variables). */
const GROUND = {
  dark: { glow: "#1e1e25", mid: "#0c0c0f", edge: "#050506", cloth: "#16161b", page: "5,5,6" },
  light: { glow: "#fffdf6", mid: "#f6f1e7", edge: "#f6f1e7", cloth: "#e6ddcb", page: "246,241,231" },
};
const ground = () => GROUND[document.documentElement.dataset.theme === "light" ? "light" : "dark"];

type Pulse = { c: number; y: number; v: number; dye: string };
type Ring = { x: number; y: number; t: number; dye: string };

type Props = {
  className?: string;
  /** Where the woven cloth begins, as a fraction of height. */
  fell?: number;
  /** Milliseconds for the shuttle to cross once. */
  rowMs?: number;
  /** Fire a payment pulse from outside (e.g. the payout moment). Increment to trigger. */
  pulseSignal?: number;
  pulseDye?: string;
};

/**
 * The hero loom: live warp threads, payment pulses of light, and a shuttle
 * weaving each arriving payment into the cloth.
 */
export default function LoomCanvas({ className, fell = 0.6, rowMs = 900, pulseSignal = 0, pulseDye }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const external = useRef<{ n: number; dye?: string }>({ n: pulseSignal, dye: pulseDye });

  useEffect(() => {
    external.current = { n: pulseSignal, dye: pulseDye };
  }, [pulseSignal, pulseDye]);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let W = 0,
      H = 0,
      dpr = 1,
      cw = 14,
      rh = 10,
      cols = 0,
      fellY = 0;
    let cloth = document.createElement("canvas");
    let clothCtx = cloth.getContext("2d")!;
    let spare = document.createElement("canvas");
    let rowCanvas = document.createElement("canvas");
    let rowIndex = 0;
    let rowDye: string = DYES.gold;
    let rowMotif = 0;
    let rowStart = performance.now();
    const dyeQueue: string[] = [];
    const pulses: Pulse[] = [];
    const rings: Ring[] = [];
    let lastPulse = 0;
    let seenExternal = external.current.n;
    const mouse = { x: -9999, y: -9999, active: false };
    let raf = 0;
    let visible = true;

    function nextDye(): string {
      if (dyeQueue.length) return dyeQueue.shift()!;
      return ROW_SEQUENCE[rowIndex % ROW_SEQUENCE.length];
    }

    function prepRow() {
      rowDye = nextDye();
      rowMotif = Math.floor(rowIndex / 12);
      rowCanvas.width = Math.ceil(cols * cw * dpr);
      rowCanvas.height = Math.ceil(rh * dpr);
      const rc = rowCanvas.getContext("2d")!;
      rc.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawRow(rc, rowIndex, 0, cols, cw, rh, rowDye, rowMotif);
    }

    function commitRow() {
      // scroll the cloth down one row, paint the finished row on top
      spare.width = cloth.width;
      spare.height = cloth.height;
      const sc = spare.getContext("2d")!;
      sc.drawImage(cloth, 0, Math.round(rh * dpr));
      sc.drawImage(rowCanvas, 0, 0);
      [cloth, spare] = [spare, cloth];
      clothCtx = cloth.getContext("2d")!;
      rowIndex++;
      prepRow();
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      W = rect.width;
      H = rect.height;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      cw = W < 640 ? 11 : 14;
      rh = Math.round(cw * 0.72);
      cols = Math.ceil(W / cw) + 1;
      fellY = H * fell;
      cloth = document.createElement("canvas");
      cloth.width = Math.ceil(cols * cw * dpr);
      cloth.height = Math.ceil((H - fellY + rh * 3) * dpr);
      clothCtx = cloth.getContext("2d")!;
      spare = document.createElement("canvas");
      rowCanvas = document.createElement("canvas");
      // pre-weave enough cloth to fill the bottom
      const pre = Math.ceil((H - fellY) / rh) + 2;
      rowIndex = 0;
      for (let i = pre; i > 0; i--) {
        prepRow();
        clothCtx.drawImage(rowCanvas, 0, Math.round((i - 1) * rh * dpr));
        rowIndex++;
      }
      prepRow();
    }

    function warpX(c: number, y: number, t: number, fellTop: number): number {
      const base = c * cw + cw / 2;
      const k = Math.max(0, 1 - y / Math.max(1, fellTop));
      let x = base + Math.sin(t * 0.0007 + c * 0.37 + y * 0.006) * 5 * k * k;
      if (mouse.active) {
        const dx = base - mouse.x;
        const dy = y - mouse.y;
        const fall = Math.exp(-(dy * dy) / (2 * 140 * 140));
        const reach = 150;
        if (Math.abs(dx) < reach) {
          const push = (1 - Math.abs(dx) / reach) ** 2 * 34 * fall * k;
          x += Math.sign(dx || 1) * push;
        }
      }
      return x;
    }

    function drawWarps(t: number, fellTop: number) {
      const step = 22;
      for (let c = 0; c < cols; c++) {
        const col = warpColor(c);
        ctx.beginPath();
        for (let y = -10; y <= fellTop + 1; y += step) {
          const yy = Math.min(y, fellTop);
          const x = warpX(c, yy, t, fellTop);
          if (y === -10) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        // the shed: alternate threads sit higher/lower, so tint them differently
        ctx.strokeStyle = shade(col, c % 2 ? -0.1 : 0.12);
        ctx.globalAlpha = 0.55 + (c % 2) * 0.15;
        ctx.lineWidth = cw * 0.34;
        ctx.stroke();
        ctx.globalAlpha = 0.25;
        ctx.strokeStyle = shade(col, 0.55);
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawPulse(p: Pulse, t: number, fellTop: number) {
      const len = 160;
      const yHead = Math.min(p.y, fellTop);
      ctx.beginPath();
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        const y = Math.max(-10, yHead - len + (len * i) / steps);
        const x = warpX(p.c, y, t, fellTop);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const g = ctx.createLinearGradient(0, yHead - len, 0, yHead);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, p.dye);
      ctx.strokeStyle = g;
      ctx.lineWidth = cw * 0.4;
      ctx.lineCap = "round";
      ctx.stroke();
      const hx = warpX(p.c, yHead, t, fellTop);
      const rg = ctx.createRadialGradient(hx, yHead, 0, hx, yHead, 22);
      rg.addColorStop(0, "rgba(255,255,255,0.95)");
      rg.addColorStop(0.25, p.dye);
      rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(hx - 22, yHead - 22, 44, 44);
      ctx.lineCap = "butt";
    }

    function drawShuttle(x: number, y: number, dye: string) {
      // comet trail of fresh weft
      const tg = ctx.createLinearGradient(x - 220, 0, x, 0);
      tg.addColorStop(0, "rgba(0,0,0,0)");
      tg.addColorStop(1, dye);
      ctx.fillStyle = tg;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(x - 220, y - rh * 0.5, 220, rh);
      ctx.globalAlpha = 1;
      // glow
      const rg = ctx.createRadialGradient(x, y, 0, x, y, 60);
      rg.addColorStop(0, "rgba(255,226,140,0.55)");
      rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(x - 60, y - 60, 120, 120);
      // the shuttle: a pointed boat of polished wood with a gold bobbin
      const L = 46,
        Hh = rh * 0.9;
      ctx.beginPath();
      ctx.moveTo(x + L / 2, y);
      ctx.quadraticCurveTo(x, y - Hh, x - L / 2, y);
      ctx.quadraticCurveTo(x, y + Hh, x + L / 2, y);
      const wg = ctx.createLinearGradient(0, y - Hh, 0, y + Hh);
      wg.addColorStop(0, "#c98b4a");
      wg.addColorStop(0.5, "#7a4520");
      wg.addColorStop(1, "#3a1d0b");
      ctx.fillStyle = wg;
      ctx.fill();
      ctx.fillStyle = DYES.goldHot;
      ctx.fillRect(x - 8, y - 1.6, 16, 3.2);
    }

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      if (!visible) return;
      const t = now;
      let p = (now - rowStart) / rowMs;
      if (p >= 1) {
        commitRow();
        rowStart = now;
        p = 0;
      }
      const e = p; // linear shuttle travel reads as weaving
      const scroll = rh * e;
      const fellTop = fellY + scroll - rh;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const g0 = ground();

      // backdrop: indigo resist-dye glow
      const bg = ctx.createRadialGradient(W * 0.5, fellY, 0, W * 0.5, fellY, Math.max(W, H) * 0.8);
      bg.addColorStop(0, g0.glow);
      bg.addColorStop(0.55, g0.mid);
      bg.addColorStop(1, g0.edge);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      drawWarps(t, fellTop + rh);

      // soften the threads behind the text column so copy stays readable
      const scrim = ctx.createRadialGradient(W * 0.2, fellY * 0.55, 0, W * 0.2, fellY * 0.55, Math.max(W * 0.55, 420));
      scrim.addColorStop(0, `rgba(${g0.page},0.78)`);
      scrim.addColorStop(0.6, `rgba(${g0.page},0.45)`);
      scrim.addColorStop(1, `rgba(${g0.page},0)`);
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, W, fellY);

      // spawn ambient payment pulses
      if (now - lastPulse > 420 + Math.random() * 500) {
        lastPulse = now;
        pulses.push({
          c: (Math.random() * cols) | 0,
          y: -20,
          v: 0.35 + Math.random() * 0.45,
          dye: FOOTER_DYES[(Math.random() * FOOTER_DYES.length) | 0],
        });
      }
      if (external.current.n !== seenExternal) {
        seenExternal = external.current.n;
        const dye = external.current.dye || DYES.goldHot;
        for (let i = 0; i < 7; i++) {
          pulses.push({ c: ((cols / 2) | 0) + i * 3 - 9, y: -40 - i * 30, v: 1.4, dye });
        }
      }
      for (let i = pulses.length - 1; i >= 0; i--) {
        const pl = pulses[i];
        pl.y += pl.v * 16;
        if (pl.y >= fellTop) {
          dyeQueue.push(pl.dye);
          if (dyeQueue.length > 6) dyeQueue.shift();
          rings.push({ x: warpX(pl.c, fellTop, t, fellTop), y: fellTop, t: now, dye: pl.dye });
          pulses.splice(i, 1);
          continue;
        }
        drawPulse(pl, t, fellTop);
      }

      // cloth ground, then committed rows + the row being woven
      ctx.fillStyle = g0.cloth;
      ctx.fillRect(0, fellTop, W, H - fellTop);
      ctx.drawImage(cloth, 0, fellY + scroll - 0, cols * cw, cloth.height / dpr);
      const wv = e * cols * cw;
      ctx.drawImage(rowCanvas, 0, 0, wv * dpr, rowCanvas.height, 0, fellTop, wv, rh);

      // ripples where pulses land
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        const k = (now - r.t) / 700;
        if (k > 1) {
          rings.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, 6 + k * 50, 2 + k * 10, 0, 0, Math.PI * 2);
        ctx.strokeStyle = r.dye;
        ctx.globalAlpha = 1 - k;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      drawShuttle(wv, fellTop + rh / 2, rowDye);

      // fade the cloth into the page bottom & sides
      const fade = ctx.createLinearGradient(0, H * 0.78, 0, H);
      fade.addColorStop(0, `rgba(${g0.page},0)`);
      fade.addColorStop(1, `rgba(${g0.page},1)`);
      ctx.fillStyle = fade;
      ctx.fillRect(0, H * 0.78, W, H * 0.22);
      const top = ctx.createLinearGradient(0, 0, 0, H * 0.45);
      top.addColorStop(0, `rgba(${g0.page},0.92)`);
      top.addColorStop(1, `rgba(${g0.page},0)`);
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, W, H * 0.45);
    }

    resize();
    const ro = new ResizeObserver(() => resize());
    ro.observe(canvas);
    const onMove = (ev: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = ev.clientX - r.left;
      mouse.y = ev.clientY - r.top;
      mouse.active = true;
    };
    const onLeave = () => (mouse.active = false);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);
    const io = new IntersectionObserver(([en]) => (visible = en.isIntersecting));
    io.observe(canvas);

    if (reduce) {
      frame(performance.now());
      cancelAnimationFrame(raf);
    } else {
      raf = requestAnimationFrame(frame);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
    };
  }, [fell, rowMs]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
