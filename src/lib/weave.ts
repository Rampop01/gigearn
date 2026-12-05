/*
  Weave engine: draws real over/under woven cells, Aso-oke / Kente style.
  Used by the hero loom and by each worker's "earnings cloth".
*/

export const DYES = {
  gold: "#f5b700",
  goldHot: "#ffd25a",
  green: "#22a565",
  madder: "#e0492f",
  sky: "#7cc4ff",
  plum: "#b06ad9",
  cream: "#f4ead5",
  indigo: "#24242b",
  indigoDeep: "#0c0c0f",
} as const;

/** The footer stripe's colour combo: gold, green, madder, cream. */
export const FOOTER_DYES = [DYES.gold, DYES.green, DYES.madder, DYES.cream];

/** Warp (vertical) colour for a column. Strips of 12 warps alternate like Aso-oke. */
export function warpColor(c: number): string {
  const strip = Math.floor(c / 12) % 4;
  const inStrip = c % 12;
  if (inStrip === 0 || inStrip === 11) return DYES.cream;
  return [DYES.indigo, "#2e2e37", DYES.indigo, "#1a1a20"][strip];
}

export type Cell = { face: "warp" | "weft"; color: string };

/**
 * Pattern for a woven cell at row r, column c, for a weft row dyed `dye`.
 * Mixes plain weave, twill and diamond motifs per strip so the cloth reads as Kente-like blocks.
 */
export function cellAt(r: number, c: number, dye: string, motif: number): Cell {
  const strip = Math.floor(c / 12);
  const x = c % 12;
  const y = r % 12;
  const kind = (strip + motif) % 3;
  let weftUp: boolean;
  if (kind === 0) {
    // diamond motif: weft floats inside the diamond
    weftUp = Math.abs(x - 5.5) + Math.abs(y - 5.5) < 4.5 ? true : (x + r) % 2 === 0;
  } else if (kind === 1) {
    // 2/2 twill
    weftUp = (x + r) % 4 < 2;
  } else {
    // weft-faced band
    weftUp = (x + r) % 3 !== 0;
  }
  return weftUp ? { face: "weft", color: dye } : { face: "warp", color: warpColor(c) };
}

/** Draw one woven cell with soft shading so it reads as a raised thread. */
export function drawCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cell: Cell,
  glow = 0,
) {
  const g =
    cell.face === "weft"
      ? ctx.createLinearGradient(0, y, 0, y + h)
      : ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, shade(cell.color, -0.28));
  g.addColorStop(0.5, shade(cell.color, 0.14 + glow * 0.5));
  g.addColorStop(1, shade(cell.color, -0.38));
  ctx.fillStyle = g;
  const inset = cell.face === "weft" ? 0.12 : 0.18;
  if (cell.face === "weft") {
    roundRect(ctx, x - 0.3, y + inset, w + 0.6, h - inset * 2, Math.min(h / 2, 3));
  } else {
    roundRect(ctx, x + inset, y - 0.3, w - inset * 2, h + 0.6, Math.min(w / 2, 3));
  }
  ctx.fill();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const shadeCache = new Map<string, string>();
/** Lighten (amt > 0) or darken (amt < 0) a hex colour. */
export function shade(hex: string, amt: number): string {
  const key = hex + amt.toFixed(2);
  const hit = shadeCache.get(key);
  if (hit) return hit;
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  if (amt >= 0) {
    r += (255 - r) * amt;
    g += (255 - g) * amt;
    b += (255 - b) * amt;
  } else {
    r *= 1 + amt;
    g *= 1 + amt;
    b *= 1 + amt;
  }
  const out = `rgb(${r | 0},${g | 0},${b | 0})`;
  shadeCache.set(key, out);
  return out;
}

/** Draw a full weft row of woven cells. */
export function drawRow(
  ctx: CanvasRenderingContext2D,
  r: number,
  y: number,
  cols: number,
  cw: number,
  rh: number,
  dye: string,
  motif: number,
  x0 = 0,
  upTo = cols,
) {
  for (let c = 0; c < Math.min(cols, upTo); c++) {
    drawCell(ctx, x0 + c * cw, y, cw, rh, cellAt(r, c, dye, motif));
  }
}
