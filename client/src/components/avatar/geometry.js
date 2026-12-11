// Parametric figure geometry for the My Model avatar. ViewBox is 200 × 470, centre x = 100.

export const CX = 100;

const BUILD_MODS = {
  slim: [-3, -3, -3, -2],
  regular: [0, 0, 0, 0],
  athletic: [4, 2, -1, 0],
  broad: [7, 5, 5, 3],
  curvy: [0, 2, -1, 6],
  plus: [5, 7, 9, 8],
};

export function skeleton({ gender = "male", build = "regular" } = {}) {
  const f = gender === "female";
  const m = BUILD_MODS[build] || BUILD_MODS.regular;
  const sw = (f ? 31 : 37) + m[0];
  const cw = (f ? 28 : 32) + m[1];
  const ww = (f ? 22 : 27) + m[2];
  const hw = (f ? 31 : 29) + m[3];
  const Y = { neckTop: 84, neckBase: 102, shoulder: 110, chest: 138, waist: 192, hip: 224, crotch: 252, knee: 340, calf: 372, ankle: 430, sole: 452 };
  const arm = (s) => [
    { x: CX + s * (sw - 4), y: Y.shoulder + 5, w: f ? 6.5 : 7.5 },
    { x: CX + s * (sw + 4), y: 190, w: f ? 5 : 6 },
    { x: CX + s * (sw + 8), y: 258, w: f ? 3.8 : 4.4 },
  ];
  const leg = (s) => [
    { x: CX + s * (hw / 2), y: Y.hip + 2, w: hw / 2 },
    { x: CX + s * 13, y: Y.knee, w: f ? 8.5 : 9.5 },
    { x: CX + s * 13.5, y: Y.calf, w: f ? 9 : 10 },
    { x: CX + s * 14, y: Y.ankle, w: f ? 5 : 6 },
  ];
  const widths = [
    [Y.shoulder, sw],
    [Y.shoulder + 14, sw - 3],
    [Y.chest, cw],
    [Y.waist, ww],
    [Y.hip, hw],
    [Y.crotch, hw - 1],
  ];
  return { f, sw, cw, ww, hw, Y, arms: [arm(-1), arm(1)], legs: [leg(-1), leg(1)], widths };
}

export function halfWidthAt(sk, y) {
  const w = sk.widths;
  if (y <= w[0][0]) return w[0][1];
  for (let i = 1; i < w.length; i++) {
    if (y <= w[i][0]) {
      const t = (y - w[i - 1][0]) / (w[i][0] - w[i - 1][0]);
      return w[i - 1][1] + (w[i][1] - w[i - 1][1]) * t;
    }
  }
  return w[w.length - 1][1];
}

const f1 = (n) => Math.round(n * 10) / 10;
const pt = (p) => `${f1(p.x)},${f1(p.y)}`;

/** Catmull-Rom spline through points as cubic Bézier segments (no leading M). */
export function curveThrough(pts) {
  let d = "";
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return d;
}

export const smoothClosed = (pts) => `M${pt(pts[0])}${curveThrough(pts)} Z`;
export const polygon = (pts) => `M${pts.map(pt).join(" L")} Z`;

function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t };
}

/** Sub-section of a limb skeleton between fractions t0..t1 of its length. */
export function sliceLimb(points, t0 = 0, t1 = 1) {
  const seg = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const l = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    seg.push(l);
    total += l;
  }
  const at = (t) => {
    let d = t * total;
    for (let i = 0; i < seg.length; i++) {
      if (d <= seg[i] || i === seg.length - 1) return lerpPoint(points[i], points[i + 1], Math.min(1, d / seg[i]));
      d -= seg[i];
    }
    return points[points.length - 1];
  };
  const out = [at(t0)];
  let acc = 0;
  for (let i = 0; i < seg.length; i++) {
    acc += seg[i];
    const t = acc / total;
    if (t > t0 && t < t1) out.push(points[i + 1]);
  }
  out.push(at(t1));
  return out;
}

/** Outline path for a limb: points carry half-width `w`; `ease` adds fabric room. */
export function limbPath(points, ease = 0, { flareEnd = 0 } = {}) {
  const left = [];
  const right = [];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const w = p.w + ease + (i === points.length - 1 ? flareEnd : 0);
    left.push({ x: p.x - dy * w, y: p.y + dx * w });
    right.push({ x: p.x + dy * w, y: p.y - dx * w });
  });
  const r = [...right].reverse();
  return `M${pt(left[0])}${curveThrough(left)} L${pt(r[0])}${curveThrough(r)} Z`;
}

/**
 * Torso-shaped garment outline from yTop (shoulder line) to yBottom.
 * `flare` widens the silhouette below the hip (dresses, kurtas); `neckW` is the neckline half-width.
 */
export function torsoPath(sk, { yBottom, ease = 2, flare = 0, neckW = 9, shoulderDrop = 0, hemCurve = 3 }) {
  const { Y } = sk;
  const pts = [];
  const startY = Y.shoulder;
  for (let y = startY; y <= yBottom; y += 10) pts.push(y);
  if (pts[pts.length - 1] !== yBottom) pts.push(yBottom);
  const half = (y) => halfWidthAt(sk, y) + ease + (y > Y.hip ? (y - Y.hip) * flare : 0);
  const leftSide = pts.map((y) => ({ x: CX - half(y), y }));
  const rightSide = pts.map((y) => ({ x: CX + half(y), y })).reverse();
  const neckY = Y.neckBase - 2;
  const lN = { x: CX - neckW, y: neckY };
  const rN = { x: CX + neckW, y: neckY };
  const lS = { x: CX - sk.sw - ease + 1, y: Y.shoulder - 1 + shoulderDrop };
  const rS = { x: CX + sk.sw + ease - 1, y: Y.shoulder - 1 + shoulderDrop };
  const hemMid = { x: CX, y: yBottom + hemCurve };
  return (
    `M${pt(lN)} L${pt(lS)}${curveThrough([lS, ...leftSide.slice(1)])}` +
    ` Q${pt(hemMid)} ${pt(rightSide[0])}` +
    `${curveThrough([...rightSide, rS])} L${pt(rN)} Z`
  );
}

/** Head outline for a face shape. */
export const FACE_GEOMETRY = {
  oval: { fw: 19, cw: 21, jw: 15.5, chin: 90, chinW: 7 },
  round: { fw: 20, cw: 23, jw: 19, chin: 88, chinW: 10 },
  square: { fw: 21, cw: 22, jw: 21, chin: 89, chinW: 12 },
  oblong: { fw: 18.5, cw: 19.5, jw: 16, chin: 94, chinW: 8 },
  heart: { fw: 22, cw: 21, jw: 14, chin: 90, chinW: 4.5 },
  diamond: { fw: 17, cw: 23, jw: 15, chin: 90, chinW: 5 },
};

export function headGeometry(faceShape = "oval", female = false) {
  const g = { ...(FACE_GEOMETRY[faceShape] || FACE_GEOMETRY.oval) };
  if (female) {
    g.jw -= 1.5;
    g.chinW -= 1;
    g.chin -= 1;
  }
  g.top = 36;
  return g;
}

export function headPath(g) {
  const { fw, cw, jw, chin, chinW, top } = g;
  const R = [
    { x: CX, y: top },
    { x: CX + fw * 0.72, y: top + 3 },
    { x: CX + fw, y: top + 16 },
    { x: CX + cw, y: 64 },
    { x: CX + jw, y: 80 },
    { x: CX + chinW, y: chin - 2 },
    { x: CX, y: chin },
  ];
  const L = R.slice(1, -1).reverse().map((p) => ({ x: 2 * CX - p.x, y: p.y }));
  return smoothClosed([...R, ...L]);
}
