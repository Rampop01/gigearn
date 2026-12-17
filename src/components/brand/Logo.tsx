/** GigEarn mark: a 4×4 woven square (over/under) next to the wordmark. */
export function Mark({ size = 22 }: { size?: number }) {
  const cells = [];
  const dyes = ["#f5b700", "#22a565", "#e0492f", "var(--cream)"];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const weft = (r + c) % 2 === 0;
      cells.push(
        <rect
          key={`${r}-${c}`}
          x={c * 6 + (weft ? 0 : 1.2)}
          y={r * 6 + (weft ? 1.2 : 0)}
          width={weft ? 6 : 3.6}
          height={weft ? 3.6 : 6}
          rx={1.6}
          style={{ fill: weft ? dyes[r] : "var(--cream)" }}
          opacity={weft ? 1 : 0.85}
        />,
      );
    }
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {cells}
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display font-bold tracking-tight ${className}`}>
      <Mark />
      <span className="text-[1.15rem] [font-stretch:110%]">
        Gig<span className="text-gold">Earn</span>
      </span>
    </span>
  );
}
