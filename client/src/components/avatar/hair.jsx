import { shade } from "@shared/colors.js";
import { CX, smoothClosed } from "./geometry";

// Every hairstyle is drawn relative to the head geometry `g` (top, fw = forehead half-width, cw = cheek).
// `back` renders behind the head/body, `front` over the face.

const P = (x, y) => ({ x, y });
const mirror = (pts) => pts.map((p) => P(2 * CX - p.x, p.y));

function cap(g, { top = 29, hairline = 46, sideX = 2.5, sideBottom = 62, peakShift = 0, inner } = {}) {
  const sx = g.fw + sideX;
  const outerL = [P(CX - sx, sideBottom), P(CX - sx - 0.6, 50), P(CX - g.fw + 0.5, top + 7), P(CX - 9 + peakShift, top + 0.6)];
  const peak = P(CX + peakShift, top);
  const outerR = [P(CX + 9 + peakShift, top + 0.6), P(CX + g.fw - 0.5, top + 7), P(CX + sx + 0.6, 50), P(CX + sx, sideBottom)];
  const innerPts = inner || [P(CX + g.fw - 1.2, sideBottom - 4), P(CX + g.fw - 3.5, hairline + 2), P(CX + 7, hairline), P(CX - 7, hairline), P(CX - g.fw + 3.5, hairline + 2), P(CX - g.fw + 1.2, sideBottom - 4)];
  return smoothClosed([...outerL, peak, ...outerR, ...innerPts]);
}

const jag = (y, from, to, steps, amp) =>
  Array.from({ length: steps + 1 }, (_, i) => P(from + ((to - from) * i) / steps, y + (i % 2 ? -amp : amp * 0.4)));

/** Long front panels that fall over the shoulders. */
function panels(g, { bottom, outer = 9, wave = 0, inset = 1 }) {
  const side = (s) => {
    const pts = [
      P(CX + s * (g.fw + 1.5), 46),
      P(CX + s * (g.cw + outer * 0.55), 66),
      P(CX + s * (g.cw + outer - wave), 92),
      P(CX + s * (g.cw + outer + wave), Math.min(bottom - 18, 120)),
      P(CX + s * (g.cw + outer - wave * 0.5), bottom - 6),
      P(CX + s * (g.cw + outer * 0.45), bottom),
      P(CX + s * (g.cw - 2 + inset), bottom - 3),
      P(CX + s * (g.cw - 3 + inset), Math.min(bottom - 20, 104)),
      P(CX + s * (g.cw - 1.5 + inset), 80),
      P(CX + s * (g.cw - 1.8), 62),
      P(CX + s * (g.fw - 2), 50),
    ];
    return smoothClosed(pts);
  };
  return [side(-1), side(1)];
}

function backFall(g, { bottom, width = 8, wave = 0 }) {
  const R = [P(CX + g.fw + 3, 44), P(CX + g.cw + width * 0.6, 70), P(CX + g.cw + width + wave, 100), P(CX + g.cw + width - wave, bottom - 10), P(CX + g.cw + width * 0.6, bottom)];
  const L = mirror(R).reverse();
  return smoothClosed([P(CX, 30), ...R, P(CX, bottom - 4), ...L]);
}

const curls = (cx, cy, r, n, spread, startAngle = 200, endAngle = 340) =>
  Array.from({ length: n }, (_, i) => {
    const a = ((startAngle + ((endAngle - startAngle) * i) / (n - 1)) * Math.PI) / 180;
    return { cx: cx + Math.cos(a) * spread, cy: cy + Math.sin(a) * spread * 0.9, r: r * (0.85 + ((i * 7) % 5) * 0.06) };
  });

/** A packed column of curls falling down one side; `s` is -1 for left, 1 for right. */
const curlColumn = (g, s, { from = 58, to = 122, r = 5.6, offsets = [4, 10] } = {}) =>
  offsets.flatMap((off, col) => {
    const step = r * 1.45;
    const n = Math.floor((to - from) / step) + 1;
    return Array.from({ length: n }, (_, i) => {
      const y = from + i * step + (col ? step / 2 : 0);
      const flare = ((y - from) / (to - from)) * 3;
      return { cx: CX + s * (g.cw + off + flare + Math.sin(i * 1.7 + col) * 0.9), cy: y, r: r * (0.88 + ((i * 5 + col * 3) % 4) * 0.05) };
    });
  });

export const HAIR = {
  "textured-crop": {
    front: (g) => [
      cap(g, {
        top: 29,
        sideX: 1.6,
        sideBottom: 60,
        inner: [P(CX + g.fw - 1.2, 56), P(CX + g.fw - 3, 49), ...jag(47.5, CX + 13, CX - 13, 8, 1.6), P(CX - g.fw + 3, 49), P(CX - g.fw + 1.2, 56)],
      }),
    ],
    texture: "choppy",
  },
  quiff: {
    front: (g) => [
      smoothClosed([
        P(CX - g.fw - 1.2, 59), P(CX - g.fw - 1.5, 48), P(CX - g.fw + 1, 34), P(CX - 9, 25), P(CX - 1, 19.5), P(CX + 8, 17.5), P(CX + 15, 21), P(CX + g.fw + 0.5, 32),
        P(CX + g.fw + 1.5, 48), P(CX + g.fw + 1.2, 59), P(CX + g.fw - 1.5, 54), P(CX + g.fw - 4, 45), P(CX + 8, 41), P(CX - 2, 43), P(CX - g.fw + 4, 46), P(CX - g.fw + 1.2, 54),
      ]),
    ],
    texture: "swept",
  },
  pompadour: {
    front: (g) => [
      smoothClosed([
        P(CX - g.fw - 1, 59), P(CX - g.fw - 1.6, 46), P(CX - g.fw - 0.5, 30), P(CX - 11, 18), P(CX, 14), P(CX + 11, 17), P(CX + g.fw, 28),
        P(CX + g.fw + 1.6, 46), P(CX + g.fw + 1, 59), P(CX + g.fw - 1.5, 54), P(CX + g.fw - 4.5, 43), P(CX + 6, 39.5), P(CX - 6, 39.5), P(CX - g.fw + 4.5, 43), P(CX - g.fw + 1.5, 54),
      ]),
    ],
    texture: "swept",
  },
  "side-part": {
    front: (g) => [
      smoothClosed([
        P(CX - g.fw - 1.8, 60), P(CX - g.fw - 2, 47), P(CX - g.fw + 0.5, 35), P(CX - 10, 29), P(CX - 7, 28.6), P(CX + 4, 26.5), P(CX + 14, 29), P(CX + g.fw + 1, 37),
        P(CX + g.fw + 2, 49), P(CX + g.fw + 1.8, 60), P(CX + g.fw - 1.4, 55), P(CX + g.fw - 3, 47), P(CX + 10, 42.5), P(CX - 4, 42), P(CX - g.fw + 4, 45.5), P(CX - g.fw + 1.4, 55),
      ]),
    ],
    part: () => `M${CX - 8},29 Q${CX - 9},36 ${CX - 10.5},43`,
    texture: "swept",
  },
  buzz: { front: (g) => [cap(g, { top: 33.2, hairline: 45, sideX: 0.9, sideBottom: 60 })], opacity: 0.88, texture: "buzz" },
  "crew-cut": { front: (g) => [cap(g, { top: 31, hairline: 44.5, sideX: 1.4, sideBottom: 60 })] },
  "slick-back": {
    front: (g) => [cap(g, { top: 29.5, hairline: 42, sideX: 1.6, sideBottom: 60, inner: [P(CX + g.fw - 1.2, 55), P(CX + g.fw - 2.5, 45), P(CX + 9, 41), P(CX, 42.5), P(CX - 9, 41), P(CX - g.fw + 2.5, 45), P(CX - g.fw + 1.2, 55)] })],
    texture: "slick",
  },
  curtains: {
    front: (g) => [
      cap(g, {
        top: 28.5,
        sideX: 2.6,
        sideBottom: 63,
        inner: [P(CX + g.fw - 0.6, 60), P(CX + g.fw - 4, 54), P(CX + 9, 49), P(CX + 3.5, 41), P(CX + 0.8, 36.5), P(CX - 0.8, 36.5), P(CX - 3.5, 41), P(CX - 9, 49), P(CX - g.fw + 4, 54), P(CX - g.fw + 0.6, 60)],
      }),
    ],
    texture: "swept",
  },
  "messy-fringe": {
    front: (g) => [
      cap(g, {
        top: 27,
        sideX: 2.8,
        sideBottom: 61,
        inner: [P(CX + g.fw - 1, 58), P(CX + g.fw - 2, 52), ...jag(53, CX + 14, CX - 14, 9, 2.4), P(CX - g.fw + 2, 52), P(CX - g.fw + 1, 58)],
      }),
    ],
    texture: "choppy",
  },
  "curly-taper": {
    front: (g) => [cap(g, { top: 30, hairline: 45, sideX: 1.2, sideBottom: 59 })],
    curls: (g) => [...curls(CX, 40, 5, 9, g.fw + 1, 190, 350), ...curls(CX, 46, 4.2, 6, 11, 200, 340)],
  },
  "long-flow": {
    back: (g) => [backFall(g, { bottom: 122, width: 7 })],
    front: (g) => [
      cap(g, {
        top: 29,
        sideX: 3.2,
        sideBottom: 96,
        inner: [P(CX + g.cw - 1, 96), P(CX + g.cw - 1.5, 76), P(CX + g.fw - 1, 56), P(CX + 8, 45), P(CX + 1, 38), P(CX - 1, 38), P(CX - 8, 45), P(CX - g.fw + 1, 56), P(CX - g.cw + 1.5, 76), P(CX - g.cw + 1, 96)],
      }),
    ],
    texture: "swept",
  },
  "man-bun": {
    bun: { cx: CX, cy: 24, r: 8.5 },
    front: (g) => [cap(g, { top: 31, hairline: 43.5, sideX: 1.5, sideBottom: 60 })],
    texture: "slick",
  },

  "long-waves": {
    back: (g) => [backFall(g, { bottom: 150, width: 11, wave: 2.5 })],
    front: (g) => [
      cap(g, { top: 29, hairline: 44, sideX: 2.6, sideBottom: 60, peakShift: -3, inner: [P(CX + g.fw - 1, 58), P(CX + g.fw - 3.5, 48), P(CX + 8, 43), P(CX - 4, 40), P(CX - 12, 46), P(CX - g.fw + 1, 56), P(CX - g.fw + 0.5, 59)] }),
      ...panels(g, { bottom: 186, outer: 10, wave: 2.6 }),
    ],
    texture: "waves",
  },
  "sleek-straight": {
    back: (g) => [backFall(g, { bottom: 150, width: 8 })],
    front: (g) => [
      cap(g, { top: 30, hairline: 43, sideX: 1.8, sideBottom: 60, inner: [P(CX + g.fw - 1, 58), P(CX + g.fw - 3, 48), P(CX + 7, 43), P(CX + 0.8, 38), P(CX - 0.8, 38), P(CX - 7, 43), P(CX - g.fw + 3, 48), P(CX - g.fw + 1, 58)] }),
      ...panels(g, { bottom: 176, outer: 7.5, wave: 0 }),
    ],
    texture: "straight",
  },
  lob: {
    back: (g) => [backFall(g, { bottom: 118, width: 9, wave: 1 })],
    front: (g) => [
      cap(g, { top: 29.5, hairline: 44, sideX: 2.4, sideBottom: 60, peakShift: -2, inner: [P(CX + g.fw - 1, 58), P(CX + g.fw - 3.5, 48), P(CX + 6, 43), P(CX - 5, 40.5), P(CX - 12, 46), P(CX - g.fw + 1, 57)] }),
      ...panels(g, { bottom: 122, outer: 9, wave: 1.2 }),
    ],
    texture: "waves",
  },
  bob: {
    back: (g) => [backFall(g, { bottom: 94, width: 8 })],
    front: (g) => [
      smoothClosed([
        P(CX - g.cw - 6, 92), P(CX - g.cw - 7, 70), P(CX - g.fw - 3, 44), P(CX - 10, 30), P(CX, 28.5), P(CX + 10, 30), P(CX + g.fw + 3, 44), P(CX + g.cw + 7, 70), P(CX + g.cw + 6, 92),
        P(CX + g.cw - 1, 93), P(CX + g.cw - 1.6, 74), P(CX + g.fw - 1, 54), P(CX + 9, 44.5), P(CX - 6, 41), P(CX - g.fw + 1, 52), P(CX - g.cw + 1.6, 74), P(CX - g.cw + 1, 93),
      ]),
    ],
    texture: "straight",
  },
  pixie: {
    front: (g) => [
      cap(g, { top: 30, sideX: 1.8, sideBottom: 62, inner: [P(CX + g.fw - 1, 59), P(CX + g.fw - 2.5, 48), P(CX + 10, 44), P(CX + 2, 45), P(CX - 7, 50), P(CX - 13, 52.5), P(CX - g.fw + 1.5, 53), P(CX - g.fw + 1, 59)] }),
    ],
    texture: "swept",
  },
  "curtain-bangs": {
    back: (g) => [backFall(g, { bottom: 150, width: 9 })],
    front: (g) => [
      cap(g, { top: 29.5, sideX: 2.2, sideBottom: 60, inner: [P(CX + g.fw - 0.8, 58), P(CX + g.fw - 3.5, 54), P(CX + 9, 50), P(CX + 3, 42), P(CX + 0.6, 38), P(CX - 0.6, 38), P(CX - 3, 42), P(CX - 9, 50), P(CX - g.fw + 3.5, 54), P(CX - g.fw + 0.8, 58)] }),
      ...panels(g, { bottom: 178, outer: 8.5, wave: 0.8 }),
    ],
    texture: "straight",
  },
  "high-pony": {
    back: (g) => [
      smoothClosed([P(CX + 4, 26), P(CX + 14, 22), P(CX + g.fw + 10, 34), P(CX + g.fw + 13, 70), P(CX + g.fw + 9, 112), P(CX + g.fw + 5, 140), P(CX + g.fw + 1, 112), P(CX + g.fw + 4, 72), P(CX + g.fw + 2, 40), P(CX + 10, 31)]),
    ],
    front: (g) => [cap(g, { top: 31.5, hairline: 43.5, sideX: 1.4, sideBottom: 59 })],
    tie: { cx: CX + 12, cy: 26, r: 3.2 },
    texture: "slick",
  },
  braid: {
    back: (g) => [backFall(g, { bottom: 98, width: 6 })],
    front: (g) => [cap(g, { top: 29.5, hairline: 44, sideX: 2.4, sideBottom: 62, peakShift: 2, inner: [P(CX + g.fw - 1, 58), P(CX + g.fw - 3.5, 47), P(CX + 10, 42), P(CX + 3, 40.5), P(CX - 8, 44), P(CX - g.fw + 1, 54), P(CX - g.fw + 0.4, 62)] })],
    braid: (g) => Array.from({ length: 10 }, (_, i) => ({ cx: CX - g.cw - 1 + Math.sin(i * 0.6) * 1.2 - i * 0.25, cy: 62 + i * 11, rx: 6.2 - i * 0.28, ry: 7 })),
    texture: "swept",
  },
  "messy-bun": {
    bun: { cx: CX, cy: 23, r: 10.5, messy: true },
    front: (g) => [cap(g, { top: 31, hairline: 44, sideX: 1.8, sideBottom: 60 })],
    strands: (g) => [`M${CX - g.fw + 1},50 q-3,12 1,24`, `M${CX + g.fw - 1},50 q3,12 -1,24`],
    texture: "swept",
  },
  "defined-curls": {
    back: (g) => [backFall(g, { bottom: 124, width: 14, wave: 2 })],
    front: (g) => [cap(g, { top: 28, hairline: 45, sideX: 3, sideBottom: 66 })],
    curls: (g) => [
      ...curlColumn(g, -1),
      ...curlColumn(g, 1),
      ...curls(CX, 44, 6.2, 11, g.fw + 5, 160, 380),
      ...curls(CX, 48, 4.4, 6, 12, 205, 335),
    ],
    texture: "curls",
  },
};

export const DEFAULT_HAIR = { male: "textured-crop", female: "long-waves", other: "curtains" };

/** Hair texture strokes for depth. */
function texture(kind, g, color) {
  const c = shade(color, 0.22);
  const strokes = {
    swept: [`M${CX - 12},40 Q${CX - 2},31 ${CX + 12},33`, `M${CX - 6},44 Q${CX + 4},36 ${CX + 15},38`],
    choppy: [`M${CX - 10},40 l3,-6`, `M${CX - 2},39 l2,-7`, `M${CX + 6},40 l2,-6`, `M${CX + 12},42 l1,-5`],
    slick: [`M${CX - 12},42 Q${CX - 10},34 ${CX - 6},30`, `M${CX},42 Q${CX + 1},34 ${CX + 2},29`, `M${CX + 12},42 Q${CX + 10},34 ${CX + 7},30`],
    waves: [`M${CX - g.cw - 5},96 q4,10 -1,20 q-4,10 1,22`, `M${CX + g.cw + 5},96 q-4,10 1,20 q4,10 -1,22`],
    straight: [`M${CX - g.cw - 4},90 L${CX - g.cw - 4},150`, `M${CX + g.cw + 4},90 L${CX + g.cw + 4},150`],
    buzz: [],
    curls: [],
  }[kind] || [];
  return strokes.map((d, i) => <path key={i} d={d} fill="none" stroke={c} strokeWidth="1" strokeLinecap="round" opacity="0.55" />);
}

export function HairBack({ style, g, color }) {
  const h = HAIR[style];
  if (!h) return null;
  const dark = shade(color, -0.18);
  return (
    <g>
      {h.back?.(g).map((d, i) => <path key={i} d={d} fill={dark} />)}
      {h.bun && <circle cx={h.bun.cx} cy={h.bun.cy} r={h.bun.r} fill={color} />}
      {h.bun?.messy && <path d={`M${h.bun.cx - 9},${h.bun.cy - 6} q-5,-2 -6,3 M${h.bun.cx + 8},${h.bun.cy - 7} q5,-3 7,1`} stroke={color} strokeWidth="1.6" fill="none" strokeLinecap="round" />}
    </g>
  );
}

export function HairFront({ style, g, color, gradientId }) {
  const h = HAIR[style];
  if (!h) return null;
  const fill = gradientId ? `url(#${gradientId})` : color;
  return (
    <g opacity={h.opacity || 1}>
      {h.front(g).map((d, i) => <path key={i} d={d} fill={fill} />)}
      {h.curls?.(g).map((c, i) => <circle key={`c${i}`} cx={c.cx} cy={c.cy} r={c.r} fill={i % 3 ? color : shade(color, 0.12)} />)}
      {h.braid?.(g).map((e, i) => (
        <ellipse key={`b${i}`} cx={e.cx} cy={e.cy} rx={e.rx} ry={e.ry} fill={i % 2 ? color : shade(color, 0.1)} stroke={shade(color, -0.25)} strokeWidth="0.6" />
      ))}
      {h.part && <path d={h.part(g)} stroke={shade(color, -0.4)} strokeWidth="0.9" fill="none" />}
      {h.tie && <circle cx={h.tie.cx} cy={h.tie.cy} r={h.tie.r} fill="#d14d72" />}
      {h.strands?.(g).map((d, i) => <path key={`s${i}`} d={d} stroke={color} strokeWidth="1.3" fill="none" strokeLinecap="round" />)}
      {texture(h.texture, g, color)}
    </g>
  );
}

// ─── Beards ───────────────────────────────────────────────────────────────────

const moustache = (thick = 1, gap = false) => {
  const t = thick;
  if (gap) return `M${CX - 9.5},77.6 Q${CX - 5},${73.6 - t} ${CX - 1},${74.4} L${CX - 1},${75.6 + t * 0.5} Q${CX - 5},${76 + t * 0.2} ${CX - 9.5},77.6 Z M${CX + 9.5},77.6 Q${CX + 5},${73.6 - t} ${CX + 1},74.4 L${CX + 1},${75.6 + t * 0.5} Q${CX + 5},${76 + t * 0.2} ${CX + 9.5},77.6 Z`;
  return `M${CX - 10},78 Q${CX - 6},${73 - t} ${CX},${73.6 - t * 0.4} Q${CX + 6},${73 - t} ${CX + 10},78 Q${CX + 6},${76.4 + t * 0.3} ${CX},${76.2 + t * 0.4} Q${CX - 6},${76.4 + t * 0.3} ${CX - 10},78 Z`;
};

function jawBeard(g, { drop = 2, side = 0, cheekY = 64, cheekX = 3, opacity = 1 }) {
  const R = [P(CX + g.cw - 0.6, cheekY - 4), P(CX + g.cw + side * 0.4, 70), P(CX + g.jw + 0.8 + side, 82 + drop * 0.3), P(CX + g.chinW + 2 + side * 0.5, g.chin + drop * 0.7), P(CX, g.chin + drop)];
  const L = mirror(R.slice(0, -1)).reverse();
  const inner = [
    P(CX - g.cw + cheekX, cheekY), P(CX - 11.5, 71), P(CX - 10, 76), P(CX - 6, 82.5), P(CX, 83.6),
    P(CX + 6, 82.5), P(CX + 10, 76), P(CX + 11.5, 71), P(CX + g.cw - cheekX, cheekY),
  ];
  return { d: smoothClosed([...R, ...L, ...inner]), opacity };
}

export const BEARDS = {
  none: () => [],
  stubble: (g) => [{ ...jawBeard(g, { drop: 0.5, cheekY: 66, cheekX: 4 }), opacity: 0.3 }, { d: moustache(0.2), opacity: 0.3 }],
  "short-boxed": (g) => [jawBeard(g, { drop: 3.2, side: 0.6, cheekY: 63, cheekX: 2.5 }), { d: moustache(0.8) }],
  full: (g) => [jawBeard(g, { drop: 11, side: 2.2, cheekY: 62, cheekX: 2 }), { d: moustache(1.3) }],
  goatee: (g) => [
    { d: smoothClosed([P(CX - 9.6, 77.5), P(CX - 9.8, 84), P(CX - 6.5, g.chin + 0.5), P(CX, g.chin + 3), P(CX + 6.5, g.chin + 0.5), P(CX + 9.8, 84), P(CX + 9.6, 77.5), P(CX + 6, 82.6), P(CX, 83.4), P(CX - 6, 82.6)]) },
    { d: moustache(0.9) },
  ],
  "van-dyke": (g) => [
    { d: smoothClosed([P(CX - 6.2, 83.5), P(CX - 5, g.chin), P(CX, g.chin + 8), P(CX + 5, g.chin), P(CX + 6.2, 83.5), P(CX, 84.6)]) },
    { d: moustache(1.1, true) },
  ],
  circle: (g) => [
    { d: smoothClosed([P(CX - 10.4, 78), P(CX - 9.6, 85.5), P(CX - 5.5, g.chin + 1), P(CX, g.chin + 2.4), P(CX + 5.5, g.chin + 1), P(CX + 9.6, 85.5), P(CX + 10.4, 78), P(CX + 6, 82.4), P(CX, 83.2), P(CX - 6, 82.4)]) },
    { d: moustache(1) },
  ],
  balbo: (g) => [
    { d: smoothClosed([P(CX - g.jw + 2, 84), P(CX - g.chinW - 1.5, g.chin - 0.5), P(CX, g.chin + 3.5), P(CX + g.chinW + 1.5, g.chin - 0.5), P(CX + g.jw - 2, 84), P(CX + 6, 83.4), P(CX, 84.6), P(CX - 6, 83.4)]) },
    { d: moustache(1, true) },
  ],
  anchor: (g) => [
    { d: smoothClosed([P(CX - g.jw + 3, 82), P(CX - g.chinW - 0.5, g.chin - 1.5), P(CX, g.chin + 6), P(CX + g.chinW + 0.5, g.chin - 1.5), P(CX + g.jw - 3, 82), P(CX + 4, 86.5), P(CX, 85), P(CX - 4, 86.5)]) },
    { d: `M${CX - 8},77 Q${CX},${73.8} ${CX + 8},77 Q${CX},${75.4} ${CX - 8},77 Z` },
  ],
  chevron: () => [{ d: `M${CX - 10.5},79 Q${CX - 7},72 ${CX},72.4 Q${CX + 7},72 ${CX + 10.5},79 Q${CX + 6},76.8 ${CX},77 Q${CX - 6},76.8 ${CX - 10.5},79 Z` }],
};

export function Beard({ style, g, color }) {
  const fn = BEARDS[style];
  if (!fn) return null;
  return (
    <g>
      {fn(g).map((p, i) => (
        <path key={i} d={p.d} fill={color} opacity={p.opacity ?? 0.96} />
      ))}
    </g>
  );
}