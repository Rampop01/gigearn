"use client";

import { useId } from "react";
import { DYES } from "@/lib/weave";

export type HeddleStatus = "idle" | "running" | "pass" | "flag" | "fail";
export type HeddleStep = { key: string; label: string; detail?: string; status: HeddleStatus };

const TONE: Record<HeddleStatus, string> = {
  idle: "color-mix(in srgb, var(--cream) 18%, transparent)",
  running: DYES.goldHot,
  pass: DYES.green,
  flag: DYES.gold,
  fail: DYES.madder,
};

const ICON: Record<HeddleStatus, string> = {
  idle: "",
  running: "",
  pass: "✓",
  flag: "!",
  fail: "✕",
};

/**
 * Four heddles (the loom frames threads pass through). A submission is a thread
 * that lights each heddle as it passes its check.
 * `progress` runs 0..steps.length; fractional values move the thread tip between frames.
 */
export default function Heddles({
  steps,
  progress,
  dye = DYES.gold,
  compact = false,
}: {
  steps: HeddleStep[];
  progress: number;
  dye?: string;
  compact?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const n = steps.length;
  const W = 1000;
  const H = compact ? 300 : 360;
  const mid = H / 2;
  const gap = W / (n + 1);
  const tipX = Math.min(W, gap * 0.35 + progress * gap);
  const failed = steps.findIndex((s) => s.status === "fail");
  const endX = failed >= 0 ? gap * (failed + 1) : tipX;

  // thread path: gentle wave, passing through each heddle eye
  const pts: string[] = [];
  for (let x = 0; x <= W; x += 20) {
    const y = mid + Math.sin(x / 70) * 6;
    pts.push(`${x === 0 ? "M" : "L"}${x},${y.toFixed(1)}`);
  }
  const d = pts.join(" ");

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Verification progress">
        <defs>
          <linearGradient id={`thr${uid}`} x1="0" x2="1">
            <stop offset="0" stopColor={dye} stopOpacity="0" />
            <stop offset="0.15" stopColor={dye} />
            <stop offset="1" stopColor="#fff" />
          </linearGradient>
          <filter id={`glow${uid}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <clipPath id={`reveal${uid}`}>
            <rect x="0" y="0" width={Math.max(0, endX)} height={H} style={{ transition: "width 0.5s cubic-bezier(.2,.8,.2,1)" }} />
          </clipPath>
        </defs>

        {/* faint unwoven thread */}
        <path d={d} style={{ stroke: "color-mix(in srgb, var(--cream) 12%, transparent)" }} strokeWidth="3" fill="none" strokeDasharray="2 8" />

        {steps.map((s, i) => {
          const x = gap * (i + 1);
          const tone = TONE[s.status];
          const lit = s.status !== "idle";
          return (
            <g key={s.key}>
              {/* heddle frame */}
              <rect
                x={x - 34}
                y={mid - (compact ? 80 : 110)}
                width="68"
                height={compact ? 160 : 220}
                rx="14"
                strokeWidth={lit ? 2 : 1}
                style={{ fill: "color-mix(in srgb, var(--indigo-900) 60%, transparent)", stroke: tone, transition: "stroke 0.4s" }}
              />
              {/* heddle wires */}
              {[-18, -9, 0, 9, 18].map((dx) => (
                <line
                  key={dx}
                  x1={x + dx}
                  x2={x + dx}
                  y1={mid - (compact ? 70 : 98)}
                  y2={mid + (compact ? 70 : 98)}
                  style={{ stroke: tone }}
                  strokeOpacity={lit ? 0.55 : 0.2}
                  strokeWidth="1.2"
                />
              ))}
              {/* eye */}
              <ellipse cx={x} cy={mid} rx="10" ry="6" fill="none" style={{ stroke: tone }} strokeWidth="2" />
              {s.status === "running" && (
                <circle cx={x} cy={mid} r="22" fill="none" style={{ stroke: tone }} strokeWidth="2" opacity="0.8">
                  <animate attributeName="r" from="10" to="40" dur="1s" repeatCount="indefinite" />
                  <animate attributeName="opacity" from="0.8" to="0" dur="1s" repeatCount="indefinite" />
                </circle>
              )}
              {lit && s.status !== "running" && (
                <g filter={`url(#glow${uid})`}>
                  <circle cx={x} cy={mid - (compact ? 96 : 132)} r="14" style={{ fill: tone }} />
                  <text
                    x={x}
                    y={mid - (compact ? 91 : 127)}
                    textAnchor="middle"
                    fontSize="15"
                    fontWeight="800"
                    fill="#050506"
                  >
                    {ICON[s.status]}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {steps.map((s, i) => {
          const x = gap * (i + 1);
          const y = mid + (compact ? 80 : 110) + 34;
          return (
            <g key={`l-${s.key}`}>
              <text
                x={x}
                y={y}
                textAnchor="middle"
                fontSize={compact ? 30 : 24}
                fontWeight="800"
                letterSpacing="2"
                style={{ fill: s.status === "idle" ? "color-mix(in srgb, var(--cream) 45%, transparent)" : TONE[s.status], textTransform: "uppercase", fontFamily: "var(--font-bricolage)" }}
              >
                {s.label}
              </text>
              {s.detail && !compact && (
                <text x={x} y={y + 26} textAnchor="middle" fontSize="16" fill="#b9b09c" style={{ fontFamily: "var(--font-geist-mono)" }}>
                  {s.detail}
                </text>
              )}
            </g>
          );
        })}

        {/* the lit thread (submission) */}
        <g clipPath={`url(#reveal${uid})`}>
          <path d={d} stroke={`url(#thr${uid})`} strokeWidth="5" fill="none" filter={`url(#glow${uid})`} strokeLinecap="round" />
        </g>
        {progress > 0 && failed < 0 && (
          <circle cx={tipX} cy={mid + Math.sin(tipX / 70) * 6} r="7" fill="#fff" filter={`url(#glow${uid})`} style={{ transition: "cx 0.5s cubic-bezier(.2,.8,.2,1)" }} />
        )}
        {failed >= 0 && (
          <g>
            {[0, 1, 2, 3, 4].map((k) => (
              <line
                key={k}
                x1={endX}
                y1={mid}
                x2={endX + 14 + k * 4}
                y2={mid - 16 + k * 8}
                stroke={DYES.madder}
                strokeWidth="2"
                strokeLinecap="round"
              />
            ))}
          </g>
        )}
      </svg>

    </div>
  );
}
