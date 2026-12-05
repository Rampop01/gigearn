import type { StudyKind } from "@/lib/types";

/** Small woven illustrations for the three project types. */
export default function KindArt({ kind, className = "" }: { kind: StudyKind; className?: string }) {
  if (kind === "survey") {
    // woven checklist: rows of weft with a gold tick column
    return (
      <svg viewBox="0 0 120 90" className={className} aria-hidden>
        {[0, 1, 2, 3].map((r) => (
          <g key={r} transform={`translate(0 ${10 + r * 19})`}>
            <rect x="8" y="0" width="12" height="12" rx="3" fill={r < 3 ? "#22a565" : "none"} stroke="#22a565" strokeWidth="2" />
            {r < 3 && <path d="M11 6 l3 3 l5 -6" stroke="#050506" strokeWidth="2.2" fill="none" strokeLinecap="round" />}
            {Array.from({ length: 9 }).map((_, c) => (
              <rect key={c} x={28 + c * 9.5} y={(c + r) % 2 ? 2 : 4} width="8" height={(c + r) % 2 ? 8 : 4} rx="2" fill={(c + r) % 2 ? "#f5b700" : "#4a4a58"} />
            ))}
          </g>
        ))}
      </svg>
    );
  }
  if (kind === "external") {
    // a thread leaving the frame and coming back with a code
    return (
      <svg viewBox="0 0 120 90" className={className} aria-hidden>
        <rect x="6" y="14" width="54" height="62" rx="10" fill="none" stroke="#7cc4ff" strokeWidth="2" strokeDasharray="4 4" />
        <path d="M30 45 C 60 10, 95 10, 104 40 S 80 82, 46 62" stroke="#f5b700" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <circle cx="104" cy="40" r="5" fill="#f5b700" />
        <rect x="70" y="58" width="44" height="18" rx="5" fill="#0c0c0f" stroke="#7cc4ff" strokeWidth="1.5" />
        <text x="92" y="71" textAnchor="middle" fontSize="10" fontFamily="monospace" fill="#7cc4ff">7K3Q</text>
        {[0, 1, 2].map((i) => (
          <rect key={i} x="16" y={26 + i * 14} width={30 - i * 6} height="5" rx="2.5" fill="#f4ead5" opacity={0.5} />
        ))}
      </svg>
    );
  }
  // job: a shuttle crossing a strip of cloth
  return (
    <svg viewBox="0 0 120 90" className={className} aria-hidden>
      {Array.from({ length: 6 }).map((_, r) =>
        Array.from({ length: 12 }).map((_, c) => (
          <rect key={`${r}${c}`} x={6 + c * 9} y={40 + r * 7} width={(c + r) % 2 ? 9 : 4} height={(c + r) % 2 ? 5 : 7} rx="2" fill={(c + r) % 2 ? ["#e0492f", "#f5b700", "#22a565"][r % 3] : "#4a4a58"} />
        )),
      )}
      <path d="M20 26 Q 60 6 100 26 Q 60 46 20 26 Z" fill="#7a4520" stroke="#c98b4a" strokeWidth="1.5" />
      <rect x="52" y="23" width="16" height="6" rx="3" fill="#ffd25a" />
    </svg>
  );
}
