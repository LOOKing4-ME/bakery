// What the cake looks like for a selection: plain boxes, ellipses and gradients the page draws with CSS
// (SPEC-cake-builder.md "3D хийх арга", ported from the canvas "4 · Өөрийн торт"). Pure, so it is tested here
// and the order page can draw the same cake without motion. Every value is a number or a CSS string built from hexes.

export type LookInput = {
  shape: string;
  grams: number;
  tiers: number;
  /** Sponge colour in the cut. */
  inner: string;
  /** Icing colour. */
  icing: string;
  decorations: string[];
  text: string;
  /** Turn in radians. */
  rot: number;
  /** Show a slice cut out, so the flavour shows. */
  cut: boolean;
};

export type Box = { x: number; y: number; w: number; h: number; radius: string; background: string; rotate: number; shadow: string };
export type TierLook = {
  left: number;
  w: number;
  /** Height of the top and bottom ellipse. */
  eh: number;
  bottomTop: number;
  bodyTop: number;
  bodyH: number;
  topTop: number;
  radius: string;
  /** clip-path of the top and bottom (a slice gap when cut, the heart outline). */
  clip: string;
  side: string;
  top: string;
  /** Body split around the cut: left width, right x, right width, right background offset. */
  leftW: number;
  rightX: number;
  rightW: number;
  rightPos: number;
  /** The two cut faces, or null. */
  faces: { h: number; layers: string; clipL: string; clipR: string } | null;
  piping: { x: number; y: number; s: number }[];
  /** Heart: the side is drawn as this many copies of the outline, 2px apart, from the bottom up (0 otherwise). */
  extrude: number;
  /** Heart: a darker copy of the outline under the top, so the top reads against the side. */
  rim: string;
};
export type CakeLook = { tiers: TierLook[]; decos: Box[]; text: { top: number; size: number; color: string } | null };

export const STAGE = { w: 342, h: 220 };
/** The piping round each tier. */
export const CREAM = "#fff8ee";
const CX = 171;
const BASE = 176;
// The slice cut out on the flavour step: 60° wide, facing the viewer. S and K are the sine and cosine of its half.
const S = 0.5;
const K = Math.sqrt(3) / 2;

/** A hex colour mixed toward black (k < 0) or white (k > 0). */
export function shade(hex: string, k: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

const luminance = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255;
};

const px = (n: number) => `${n.toFixed(1)}px`;

/** A heart seen from above at an angle: n points of its outline in a w×h box, the point toward the viewer. */
export function heartPoints(w: number, h: number, n = 32): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    return [w / 2 + (x / 17) * (w / 2), h / 2 - ((y + 2) / 15) * (h / 2)];
  });
}

const polygon = (pts: [number, number][]) => `polygon(${pts.map(([x, y]) => `${px(x)} ${px(y)}`).join(", ")})`;

/** Whether a point of a w×h top view lies in the slice cut toward the viewer. */
const inSlice = (x: number, y: number, rx: number, ry: number) => y > ry && Math.abs(x - rx) / rx < ((y - ry) / ry) * (S / K);

/**
 * The heart's outline with the slice cut out: the run of points inside it becomes the centre. Also gives the two points
 * where the cut meets the outline (left and right), where the cut faces start.
 */
function heartCut(w: number, h: number): { outline: [number, number][]; left: [number, number]; right: [number, number] } {
  const rx = w / 2;
  const ry = h / 2;
  const pts = heartPoints(w, h, 64);
  const outline: [number, number][] = [];
  let right = pts[0];
  let left = pts[0];
  pts.forEach((p, i) => {
    const inside = inSlice(p[0], p[1], rx, ry);
    const before = inSlice(...pts[(i + pts.length - 1) % pts.length], rx, ry);
    if (inside && !before) {
      right = pts[i - 1];
      outline.push([rx, ry]);
    }
    if (!inside && before) left = p;
    if (!inside) outline.push(p);
  });
  return { outline, left, right };
}

export function cakeLook(input: LookInput): CakeLook {
  const count = Math.max(1, Math.min(5, Math.round(input.tiers)));
  const grams = Math.max(1000, Math.min(8000, input.grams || 1000));
  const w0 = 150 + (80 * (grams - 1000)) / 7000;
  const tierH = Math.round(Math.min(84, 132 / count));
  const icing = input.icing;
  const side = `linear-gradient(90deg, ${shade(icing, -0.28)} 0%, ${icing} 38%, ${shade(icing, 0.12)} 55%, ${shade(icing, -0.32)} 100%)`;
  const top = shade(icing, 0.18);
  const radius = input.shape === "square" ? "18px" : "50%";
  const sponge = input.inner;
  const filling = shade(input.inner, 0.8);

  const tiers: TierLook[] = [];
  let bottom = BASE;
  let w = w0;
  for (let k = 0; k < count; k++) {
    w = w0 * 0.8 ** k;
    const rx = w / 2;
    const heart = input.shape === "heart";
    // A heart needs a deeper top view than a round cake to read as one.
    const ry = Math.round(w * (heart ? 0.17 : 0.11));
    const bodyTop = bottom - tierH;
    const cut = input.cut;
    const hc = heart && cut ? heartCut(w, ry * 2) : null;
    const clip = heart
      ? polygon(hc ? hc.outline : heartPoints(w, ry * 2))
      : cut
          ? `polygon(0px 0px, ${px(w)} 0px, ${px(w)} ${px(2 * ry)}, ${px(rx + 3 * rx * S)} ${px(ry + 3 * ry * K)}, ${px(rx)} ${px(ry)}, ${px(rx - 3 * rx * S)} ${px(ry + 3 * ry * K)}, 0px ${px(2 * ry)})`
          : "none";
    const face = (sgn: number) => {
      // Where this wall of the cut meets the outline.
      const [ex, ey] = hc ? (sgn < 0 ? hc.left : hc.right) : [rx + sgn * rx * S, ry + ry * K];
      return polygon([[rx, ry], [ex, ey], [ex, ey + tierH], [rx, ry + tierH]]);
    };
    const L = (tierH - 6) / 5;
    const band = (a: number, b: number, col: string) => `${col} ${px(a)}, ${col} ${px(b)}`;
    const layers = `linear-gradient(180deg, ${[
      band(0, ry + 6, top),
      band(ry + 6, ry + 6 + L, sponge),
      band(ry + 6 + L, ry + 6 + 2 * L, filling),
      band(ry + 6 + 2 * L, ry + 6 + 3 * L, sponge),
      band(ry + 6 + 3 * L, ry + 6 + 4 * L, filling),
      band(ry + 6 + 4 * L, ry + tierH + 2 * ry, sponge),
    ].join(", ")})`;
    const piping: TierLook["piping"] = [];
    const beads = Math.round(w / 12);
    // The heart does not turn (it is not round); its beads follow the front of the outline.
    if (heart) for (const [x, y] of heartPoints(w, ry * 2, beads * 2)) if (y > ry * 0.9 && !(cut && inSlice(x, y, rx, ry))) piping.push({ x: CX - rx + x - 6, y: bottom - ry + y - 7, s: 12 });
    for (let i = 0; i < (heart ? 0 : beads); i++) {
      const a = input.rot + (i * Math.PI * 2) / beads;
      if (Math.sin(a) < 0.05 || (cut && Math.sin(a) > K)) continue;
      piping.push({ x: CX + Math.cos(a) * (rx - 4) - 6, y: bottom + Math.sin(a) * ry - 7, s: 12 });
    }
    const slice = cut;
    tiers.push({
      left: CX - rx,
      w,
      eh: ry * 2,
      bottomTop: bottom - ry,
      bodyTop,
      bodyH: tierH,
      topTop: bodyTop - ry,
      radius,
      clip,
      side,
      top,
      leftW: slice && !heart ? rx - rx * S : w,
      rightX: CX + rx * S,
      rightW: slice && !heart ? rx - rx * S : 0,
      rightPos: -(rx + rx * S),
      faces: slice ? { h: tierH + 2 * ry, layers, clipL: face(-1), clipR: face(1) } : null,
      piping,
      extrude: heart ? Math.ceil(tierH / 2) : 0,
      rim: shade(icing, -0.22),
    });
    bottom = bodyTop;
  }

  // Decorations sit on the top tier, nearest last so they cover the ones behind.
  const trx = w / 2;
  const tryy = Math.round(w * (input.shape === "heart" ? 0.17 : 0.11));
  const topCy = bottom;
  const decos: (Box & { z: number })[] = [];
  const ring = (n: number, r: number, add: (x: number, y: number, depth: number, i: number) => void) => {
    for (let i = 0; i < n; i++) {
      const a = input.rot + (i * Math.PI * 2) / n;
      const depth = Math.sin(a);
      if (input.cut && depth > K) continue;
      add(CX + Math.cos(a) * trx * r, topCy + depth * tryy * r, depth, i);
    }
  };
  const round = (x: number, y: number, s: number, background: string, shadow: string, z: number) =>
    decos.push({ x: x - s / 2, y: y - s + 2, w: s, h: s, radius: "50%", background, rotate: 0, shadow, z });
  const gloss = "inset -3px -3px 0 rgba(0,0,0,0.18), inset 2px 2px 0 rgba(255,255,255,0.35)";
  const has = (k: string) => input.decorations.includes(k);

  if (has("drip")) {
    // Chocolate running down the front of the top tier.
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI;
      const h = 10 + ((i * 7) % 4) * 5;
      decos.push({ x: CX + Math.cos(a) * (trx - 3) - 4, y: topCy + Math.sin(a) * tryy - 2, w: 8, h, radius: "0 0 5px 5px", background: "#4a2a1c", rotate: 0, shadow: "none", z: -2 });
    }
  }
  if (has("pearl")) ring(22, 0.94, (x, y, d) => round(x, y, 6, "#fffaf0", "inset -1px -1px 0 rgba(0,0,0,0.15)", d));
  if (has("macaron")) {
    const tints = ["#f4b6c6", "#b9d8a6", "#f7dc7e"];
    ring(6, 0.78, (x, y, d, i) => decos.push({ x: x - 8, y: y - 10, w: 16, h: 10, radius: "6px", background: tints[i % 3], rotate: 0, shadow: "inset 0 -3px 0 rgba(255,255,255,0.7)", z: d }));
  }
  if (has("fruit")) {
    const berries = ["#c8233a", "#3b3f8f"];
    ring(7, 0.62, (x, y, d, i) => round(x, y, 14 + d * 3, berries[i % 3 === 1 ? 1 : 0], gloss, d));
  }
  if (has("flower")) {
    ring(5, 0.45, (x, y, d, i) => {
      const s = 18 + d * 3;
      round(x, y, s, "#f2c14e", `inset 0 0 0 ${(s / 2 - 3).toFixed(1)}px ${i % 2 ? "#ffffff" : "#f3c6d3"}`, d);
    });
  }
  if (has("candle")) {
    const xs = input.text ? [-trx * 0.55, trx * 0.55] : [0];
    for (const dx of xs) {
      decos.push({ x: CX + dx - 2.5, y: topCy - 30, w: 5, h: 26, radius: "2px", background: "repeating-linear-gradient(45deg,#ffffff 0 4px,#7d8fd0 4px 8px)", rotate: 0, shadow: "none", z: 2 });
      decos.push({ x: CX + dx - 3.5, y: topCy - 41, w: 7, h: 11, radius: "50% 50% 50% 50% / 60% 60% 40% 40%", background: "#f6b73c", rotate: 0, shadow: "0 0 8px rgba(246,183,60,0.8)", z: 2 });
    }
  }
  decos.sort((p, q) => p.z - q.z);

  const text = input.text.trim();
  return {
    tiers,
    decos,
    text: text
      ? { top: topCy - 11, size: Math.max(10, Math.min(18, Math.floor(((w * 0.8) / text.length) * 1.6))), color: luminance(icing) > 0.6 ? "#5a2a30" : "#fff8ee" }
      : null,
  };
}
