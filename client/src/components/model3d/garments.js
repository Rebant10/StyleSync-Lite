import * as THREE from "three";
import { colorHex, isDark, normalizeColorName, shade } from "@shared/colors.js";
import { ARM_CAP, sampleLine } from "./body";
import { clamp, cylinder, ellipsoid, gauss, gridGeometry, lerp, mergeAll, noise3, roundedBox, smooth, TAU, tubeGeometry } from "./geometry";
import { FABRIC_OF } from "./materials";
import { photoMode } from "./photo";

// Garments are offsets of the body's own surfaces (torso, legs, arms), with real edges, collars,
// plackets, pockets and folds. Every builder returns [{ geo, mat }] where `mat` is a role name
// resolved in avatar.js (main | accent | trim | lining | button | metal | zip | thread).

const EASE = { slim: 0.004, regular: 0.008, relaxed: 0.015, oversized: 0.024 };
const LOOSE = { slim: 0, regular: 0.35, relaxed: 0.7, oversized: 0.95 };

/** The colour measured from the item's own photo, while it still matches the colour name on the item. */
const photoHex = (item, i) => {
  const name = item.color?.[i];
  const p = name && (item.palette || []).find((c) => c?.hex && normalizeColorName(c.name) === normalizeColorName(name));
  return p ? p.hex : null;
};

export function garmentSpec(item, seed = 1) {
  if (!item) return null;
  const sub = String(item.category?.sub || "").toLowerCase();
  const name0 = item.color?.[0] || "gray";
  const color = photoHex(item, 0) || colorHex(name0);
  const second = item.color?.[1] ? photoHex(item, 1) || colorHex(item.color[1]) : null;
  let pattern = item.pattern || "solid";
  if (pattern === "solid" && (/denim/.test(name0) || sub === "jeans" || sub === "denim jacket")) pattern = sub === "jeans" || sub === "denim jacket" ? "denim" : pattern;
  const accent = second || (pattern === "striped" || pattern === "checked" ? (isDark(color) ? shade(color, 0.7) : shade(color, -0.5)) : shade(color, isDark(color) ? 0.3 : -0.25));
  const mode = item.cutoutUrl ? photoMode(item.category?.main, sub) : null;
  return {
    sub,
    main: item.category?.main,
    color,
    accent,
    pattern,
    fabric: FABRIC_OF[sub] || "woven",
    fit: EASE[item.fit] !== undefined ? item.fit : "regular",
    swatchUrl: item.swatchUrl || null,
    photoUrl: mode ? item.cutoutUrl : null,
    photoMode: mode,
    photoFlat: pattern === "solid",
    seed,
    key: `${item._id || item.id || sub}:${color}:${accent}:${pattern}:${item.fit || ""}:${item.swatchUrl || ""}:${mode ? item.cutoutUrl : ""}`,
    name: item.name || "",
  };
}

// ─── Surface helpers ──────────────────────────────────────────────────────────

/** Leg centre and radius at height y. */
function legAtY(body, y) {
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 22; k++) {
    const m = (lo + hi) / 2;
    if (sampleLine(body.legPath, m)[1] > y) lo = m;
    else hi = m;
  }
  const t = (lo + hi) / 2;
  const P = sampleLine(body.legPath, t);
  return { t, x: P[0], z: P[2], r: body.legR(t) };
}

/** Distance along the horizontal ray (dx, dz) to the boundary of the convex hull of both leg circles. */
function legHullRadius(L, dx, dz) {
  let best = 0;
  for (const cx of [L.x, -L.x]) {
    const b = dx * cx + dz * L.z;
    const disc = b * b - (cx * cx + L.z * L.z - L.r * L.r);
    if (disc >= 0) best = Math.max(best, b + Math.sqrt(disc));
  }
  if (Math.abs(dz) > 1e-6) {
    for (const zl of [L.z + L.r, L.z - L.r]) {
      const s = zl / dz;
      if (s > 0 && Math.abs(s * dx) <= Math.abs(L.x)) best = Math.max(best, s);
    }
  }
  return best;
}

/**
 * A point on a garment that hangs from the body: follows the torso above the hip (optionally draping
 * straight down from the chest), and below the hip flares or tapers while always clearing both legs.
 */
function hangPoint(body, y, t, e, { loose = 0, flare = 0, taper = 0, skirt = false, legPad = null } = {}) {
  const hipY = body.y.hip;
  const above = y >= hipY || !skirt;
  const yy = above ? Math.max(y, body.y.crotch) : hipY;
  const p = body.torso(yy, t, 0, { garment: true });
  let R = Math.hypot(p[0], p[2]) || 1e-6;
  const dx = p[0] / R;
  const dz = p[2] / R;
  if (loose > 0 && y < body.y.chest) {
    const c = body.torso(body.y.chest, t, 0, { garment: true });
    const Rc = Math.hypot(c[0], c[2]);
    const k = loose * (1 - smooth(body.y.hip - 0.04, body.y.hip - 0.2, y) * 0.3);
    R += k * Math.max(0, Rc - R) * (dz > 0 ? 1 : 0.85);
  }
  if (!above) {
    const dy = hipY - y;
    R = R * (1 + flare * dy * 2.2) - taper * dy * R;
  }
  let out = R + e;
  const legTop = body.legPath[0][1];
  if (y < legTop + 0.045) {
    const L = legAtY(body, y);
    let need = legHullRadius(L, dx, dz) + 0.004 + e;
    // Over trousers the clearance is measured from the trouser legs, not added on top of them.
    if (legPad) need = Math.max(need, legHullRadius({ ...L, r: L.r + legPad(L.t) }, dx, dz) + 0.005);
    out += Math.max(0, need - out) * smooth(legTop + 0.045, legTop - 0.004, y);
  }
  return [dx * out, y, dz * out];
}

/**
 * Torso-and-below garment panel. Rows run from yBot(t) to yTop(t); with `open(y)` the front centre is
 * left open between ±open(y) (jackets, cardigans, V-necks that go to the hem).
 */
function shell(body, { yBot, yTop, open, e, opts = {}, keep, rows = 70, cols = 96, edge = { top: true, bottom: true, front: true }, edgeR = 0.0018 }) {
  const eAt = typeof e === "function" ? e : () => e;
  const at = (i, j) => {
    let t;
    let y;
    if (open) {
      y = lerp(yBot(0), yTop(Math.PI), i / rows);
      const o = open(y);
      t = lerp(o, TAU - o, j / cols);
    } else {
      t = (j / cols) * TAU - Math.PI;
      y = lerp(yBot(t), yTop(t), i / rows);
    }
    return { t, y };
  };
  const P = (i, j, extra = 0) => {
    const { t, y } = at(i, j);
    return hangPoint(body, y, t, eAt(y, t) + extra, opts);
  };
  const geo = gridGeometry(rows, cols, (i, j) => P(i, j), {
    centerCol: open ? cols / 2 : cols / 2,
    inside: [0, body.y.waist, 0],
    keep: keep ? (i, j) => {
      const { t, y } = at(i + 0.5, j + 0.5);
      return keep(y, t);
    } : undefined,
  });
  const edges = [];
  if (edge) {
    const ring = (fixed, n, byRow) => {
      const pts = [];
      for (let k = 0; k <= n; k++) pts.push(byRow ? P(fixed, k, edgeR * 0.6) : P(k, fixed, edgeR * 0.6));
      return pts;
    };
    if (edge.bottom) edges.push(tubeGeometry(ring(0, cols, true), edgeR, { radial: 6, caps: false }));
    if (edge.top) edges.push(tubeGeometry(ring(rows, cols, true), edgeR, { radial: 6, caps: false }));
    if (open && edge.front) {
      edges.push(tubeGeometry(ring(0, rows, false), edgeR, { radial: 6 }));
      edges.push(tubeGeometry(ring(cols, rows, false), edgeR, { radial: 6 }));
    }
  }
  return { geo, edges: edges.length ? mergeAll(edges) : null, P, at };
}

function sleeve(body, side, { t1, e, flare = 0, folds = 0, cuff = 0, rolled = false, edgeR = 0.0018, gather = 0 }) {
  const capRows = 8;
  const rows = 40;
  const tAt = (i) => (i < capRows ? lerp(ARM_CAP, 0, i / capRows) : lerp(0, t1, (i - capRows) / rows));
  const E = (t, a) => {
    // Over the shoulder the sleeve sits on the deltoid; its ease only shows lower down, or the cap balloons.
    let x = e * lerp(0.3, 1, smooth(-0.02, 0.3, t)) + flare * smooth(0.15, 1, t) * (t1 > 0.5 ? 1 : 0.6);
    if (folds) x += folds * 0.0035 * Math.max(0, Math.sin(t * 70 + a * 0.6)) * gauss(t - 0.5, 0.09);
    if (gather) x -= gather * smooth(t1 - 0.08, t1, t);
    return x + 0.0012 * noise3(t * 20, a * 2, side);
  };
  const geo = gridGeometry(capRows + rows, 28, (i, j) => {
    const t = tAt(i);
    const a = (j / 28) * TAU - Math.PI;
    return body.armPoint(side, t, a, E(t, a));
  }, { centerCol: 14 });
  const ring = [];
  for (let k = 0; k <= 28; k++) {
    const a = (k / 28) * TAU - Math.PI;
    ring.push(body.armPoint(side, t1, a, E(t1, a) + edgeR * 0.5));
  }
  const parts = [{ geo, mat: "main" }, { geo: tubeGeometry(ring, edgeR, { radial: 6, caps: false }), mat: "main" }];
  if (cuff) {
    const c = gridGeometry(4, 28, (i, j) => {
      const t = lerp(t1 - cuff, t1, i / 4);
      const a = (j / 28) * TAU - Math.PI;
      return body.armPoint(side, t, a, E(t, a) + 0.0022);
    }, { centerCol: 14 });
    parts.push({ geo: c, mat: rolled ? "main" : "cuff" });
  }
  if (rolled) {
    const r2 = [];
    for (let k = 0; k <= 28; k++) {
      const a = (k / 28) * TAU - Math.PI;
      r2.push(body.armPoint(side, t1 - cuff, a, E(t1, a) + 0.003));
    }
    parts.push({ geo: tubeGeometry(r2, 0.0026, { radial: 6, caps: false }), mat: "main" });
  }
  return parts;
}

/** Small panel lying on a garment shell (pockets, plackets, yokes). P(y, t) gives the shell point. */
function panel(Pfn, { y0, y1, t0, t1, rows = 6, cols = 8, lift = 0.002, shape }) {
  return gridGeometry(rows, cols, (i, j) => {
    const v = i / rows;
    let u = j / cols;
    if (shape) u = shape(u, v);
    const y = lerp(y0, y1, v);
    const t = lerp(t0, t1, u);
    return Pfn(y, t, lift);
  }, { centerCol: cols / 2, inside: [0, (y0 + y1) / 2, 0] });
}

function buttons(Pfn, list, { r = 0.0055, lift = 0.0028, mat = "button" } = {}) {
  const geos = list.map(([y, t]) => {
    const p = Pfn(y, t, lift);
    const q = Pfn(y, t, lift + 0.01);
    const dir = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
    const g = cylinder(r, 0.0022, [0, 0, 0], { seg: 14 });
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    g.translate(...p);
    return g;
  });
  return { geo: mergeAll(geos), mat };
}

function seam(Pfn, pts, { r = 0.0011, lift = 0.0016, mat = "thread" } = {}) {
  return { geo: tubeGeometry(pts.map(([y, t]) => Pfn(y, t, lift)), r, { radial: 5 }), mat };
}

// ─── Necklines & collars ──────────────────────────────────────────────────────

function necklineTop(body, kind) {
  const nb = body.y.neckBase;
  const H = body.H;
  return (t) => {
    const f = Math.max(0, Math.cos(t));
    const a = Math.abs(t);
    switch (kind) {
      case "v": return lerp(nb - 0.13 * (H / 1.76), nb - 0.008, smooth(0, 0.62, a));
      case "deep-v": return lerp(nb - 0.19 * (H / 1.76), nb - 0.01, smooth(0, 0.7, a));
      case "scoop": return lerp(nb - 0.11 * (H / 1.76), nb - 0.012, smooth(0, 1.1, a) ** 0.8);
      case "square": return a < 0.75 ? nb - 0.1 * (H / 1.76) : nb - 0.01;
      case "boat": return nb - 0.012 - 0.008 * f;
      case "high": return nb + 0.004 - 0.012 * f * f;
      case "placket": return a < 0.12 ? nb - 0.055 : nb - 0.004 - 0.02 * f * f;
      default: return nb - 0.004 - 0.026 * f * f;
    }
  };
}

/** Ring point around the base of the neck (for collars, scarves, chains). */
function neckRing(body, y, t, extra = 0) {
  const n = body.neck;
  const hc = body.head.center;
  const zc = lerp(-0.006 * body.s, hc[2] - 0.026 * body.s, clamp((y - n.y0) / (n.y1 - n.y0)));
  const r = n.r * 1.1 + extra;
  return [r * Math.sin(t), y, zc + r * 1.08 * Math.cos(t)];
}

function shirtCollar(body, { spread = 1, height = 0.032, points = 0.075, mat = "main", soft = false }) {
  const yb = body.y.neckBase - 0.008;
  const band = gridGeometry(4, 40, (i, j) => {
    const t = lerp(0.1, TAU - 0.1, j / 40);
    return neckRing(body, yb + (height * 0.75 * i) / 4, t, 0.008 + 0.002 * (i / 4));
  }, { centerCol: 20, inside: [0, yb, 0] });
  const leaf = gridGeometry(6, 44, (i, j) => {
    const u = j / 44;
    const t = lerp(0.06, TAU - 0.06, u);
    const front = 1 - smooth(0.25, 1.1, Math.min(Math.abs(t), Math.abs(TAU - t)));
    const v = i / 6;
    const top = neckRing(body, yb + height * 0.78, t, 0.011);
    const down = (0.036 + (points - 0.036) * front) * (soft ? 0.85 : 1);
    const out = 0.012 + 0.03 * spread * v + 0.012 * front * v;
    const e = neckRing(body, yb + height * 0.78 - down * v, t, 0.011 + out);
    return [lerp(top[0], e[0], 1) + Math.sin(t) * front * v * 0.006 * spread, e[1], e[2] + front * v * 0.006];
  }, { centerCol: 22, inside: [0, yb, -0.02] });
  return [{ geo: band, mat }, { geo: leaf, mat }];
}

function mandarinCollar(body, { height = 0.03, mat = "main", gap = 0.12 } = {}) {
  const yb = body.y.neckBase - 0.01;
  const g = gridGeometry(4, 40, (i, j) => {
    const t = lerp(gap, TAU - gap, j / 40);
    return neckRing(body, yb + (height * i) / 4, t, 0.008 + 0.0015 * (1 - i / 4));
  }, { centerCol: 20, inside: [0, yb, 0] });
  const rim = [];
  for (let k = 0; k <= 40; k++) rim.push(neckRing(body, yb + height, lerp(gap, TAU - gap, k / 40), 0.008));
  return [{ geo: g, mat }, { geo: tubeGeometry(rim, 0.0016, { radial: 6 }), mat }];
}

function ribCollar(body, { height = 0.016, mat = "trim", extra = 0.006 } = {}) {
  const top = necklineTop(body, "crew");
  const g = gridGeometry(3, 48, (i, j) => {
    const t = (j / 48) * TAU - Math.PI;
    const y = top(t) - 0.002 + (height * i) / 3;
    const p = hangPoint(body, Math.min(y, body.y.neckBase), t, 0.0);
    const r = neckRing(body, y, t, extra);
    const k = smooth(body.y.neckBase - 0.03, body.y.neckBase, y);
    return [lerp(p[0], r[0], k) * 1.02, y, lerp(p[2], r[2], k) * 1.02];
  }, { centerCol: 24, inside: [0, body.y.neckBase - 0.05, 0] });
  return [{ geo: g, mat }];
}

function turtleneckTube(body, mat = "main") {
  const y0 = body.y.neckBase - 0.012;
  const y1 = body.neck.y1 - 0.02;
  const g = gridGeometry(10, 40, (i, j) => {
    const t = (j / 40) * TAU - Math.PI;
    const v = i / 10;
    const y = lerp(y0, y1, v);
    const fold = 0.006 * Math.max(0, Math.sin(v * Math.PI * 3)) + (v > 0.45 ? 0.004 : 0);
    return neckRing(body, y, t, 0.006 + fold);
  }, { centerCol: 20, inside: [0, y0, 0] });
  return [{ geo: g, mat }];
}

function hood(body, mat = "main", lining = "lining") {
  const s = body.s;
  const nb = body.y.neckBase;
  const roll = [];
  for (let k = 0; k <= 30; k++) {
    const t = lerp(0.55, TAU - 0.55, k / 30);
    const back = Math.abs(Math.cos(t / 2));
    roll.push(neckRing(body, nb - 0.006 + 0.012 * (1 - back), t, 0.024 + 0.004 * (1 - back)));
  }
  const tube = tubeGeometry(roll, (t) => 0.019 * s * (0.75 + 0.25 * Math.sin(Math.PI * t)), { radial: 12 });
  const k = body.torsoKeys(body.y.shoulder - 0.05);
  const bowl = ellipsoid(0.12 * s, 0.11 * s, 0.035 * s, [0, body.y.shoulder - 0.04, -k.db - 0.045 * s], { w: 24, h: 16, rot: [0.25, 0, 0] });
  const strings = [];
  for (const sg of [1, -1]) {
    const top = neckRing(body, nb - 0.012, sg * 0.42, 0.028);
    const pts = [top];
    for (let q = 1; q <= 8; q++) pts.push(body.pushOut([top[0] + sg * 0.004 * q * 0.3, top[1] - q * 0.024, top[2] + 0.004], 0.024));
    strings.push(tubeGeometry(pts, 0.0028 * s, { radial: 6 }));
    const end = pts[pts.length - 1];
    strings.push(cylinder(0.0034 * s, 0.024, [end[0], end[1] - 0.012, end[2] + 0.001], { seg: 8 }));
  }
  return [{ geo: tube, mat }, { geo: bowl, mat }, { geo: mergeAll(strings), mat: "string" }];
}

function lapels(Pfn, body, { buttonY, topY, width = 0.07, mat = "main", collar = true, notch = true, open }) {
  const parts = [];
  for (const sg of [1, -1]) {
    const g = gridGeometry(14, 6, (i, j) => {
      const v = i / 14;
      const y = lerp(buttonY, topY, v);
      const o = open(y);
      const w = width * smooth(0, 0.35, v) * (1 - 0.45 * smooth(0.78, 1, v)) * (notch && v > 0.8 && v < 0.86 ? 0.55 : 1);
      const R = 0.17 * body.s;
      const t0 = o;
      const t1 = o + w / R;
      const t = lerp(t0, t1, j / 6);
      return Pfn(y, sg * t, 0.004 + 0.003 * (j / 6));
    }, { centerCol: 3, inside: [0, body.y.chest, 0] });
    parts.push({ geo: g, mat });
  }
  if (collar) {
    const yb = body.y.neckBase - 0.012;
    const c = gridGeometry(5, 36, (i, j) => {
      const t = lerp(0.75, TAU - 0.75, j / 36);
      const v = i / 5;
      const top = neckRing(body, yb + 0.026, t, 0.014);
      const out = neckRing(body, yb + 0.026 - 0.04 * v, t, 0.016 + 0.03 * v);
      return [out[0], out[1], lerp(top[2], out[2], 1)];
    }, { centerCol: 18, inside: [0, yb, -0.02] });
    parts.push({ geo: c, mat });
  }
  return parts;
}

// ─── Tops ─────────────────────────────────────────────────────────────────────

const SLEEVE_T = { short: 0.3, elbow: 0.5, three: 0.72, long: 0.985, cap: 0.12 };

/** Top garments (and the upper half of one-pieces). Returns { parts, e(y,t) } so layers can sit over it. */
export function buildTop(body, spec, { hemY, tucked = false, under = 0, over = false, legPad = null } = {}) {
  const sub = spec.sub;
  const fit = spec.fit;
  const parts = [];
  const H = body.H;
  const female = body.female;
  let baseE = EASE[fit] + (over ? 0.006 : 0);
  let loose = LOOSE[fit];
  let neck = "crew";
  let sleeveT = SLEEVE_T.short;
  let cuff = 0;
  let collar = null;
  let placket = false;
  let hemRib = false;
  let tail = false;
  let sleeveless = false;
  let defaultHem = body.y.crotch + 0.04 * (H / 1.76);
  let flare = 0;
  switch (sub) {
    case "graphic tee":
    case "t-shirt":
      if (fit === "oversized") sleeveT = 0.4;
      break;
    case "polo":
      collar = "polo";
      placket = "short";
      break;
    case "shirt":
    case "formal shirt":
    case "linen shirt":
      collar = "shirt";
      placket = "full";
      sleeveT = sub === "linen shirt" ? 0.6 : SLEEVE_T.long;
      cuff = sub === "linen shirt" ? 0.05 : 0.07;
      neck = "placket";
      tail = true;
      if (sub === "formal shirt") baseE = Math.min(baseE, 0.007);
      break;
    case "blouse":
      neck = "v";
      sleeveT = SLEEVE_T.three;
      cuff = 0.03;
      flare = 0.008;
      loose = Math.max(loose, 0.6);
      break;
    case "tank top":
      sleeveless = true;
      neck = "scoop";
      baseE = Math.min(baseE, 0.005);
      break;
    case "crop top":
      sleeveT = female ? SLEEVE_T.cap : SLEEVE_T.short;
      neck = female ? "square" : "crew";
      baseE = 0.004;
      loose = 0;
      defaultHem = body.y.waist + 0.035 * (H / 1.76);
      break;
    case "hoodie":
    case "sweatshirt":
      sleeveT = SLEEVE_T.long;
      cuff = 0.05;
      hemRib = true;
      baseE = Math.max(baseE, 0.014);
      loose = Math.max(loose, 0.6);
      collar = sub === "hoodie" ? "hood" : "rib";
      break;
    case "sweater":
      sleeveT = SLEEVE_T.long;
      cuff = 0.05;
      hemRib = true;
      collar = "rib";
      baseE = Math.max(baseE, 0.011);
      break;
    case "turtleneck":
      sleeveT = SLEEVE_T.long;
      cuff = 0.05;
      collar = "turtle";
      neck = "high";
      baseE = Math.min(baseE + 0.002, 0.012);
      break;
    case "kurta":
    case "kurti":
      sleeveT = sub === "kurta" ? SLEEVE_T.long : SLEEVE_T.three;
      collar = sub === "kurta" ? "mandarin" : null;
      neck = sub === "kurta" ? "placket" : "v";
      placket = sub === "kurta" ? "kurta" : false;
      defaultHem = sub === "kurta" ? body.y.knee + 0.06 * (H / 1.76) : body.y.knee + 0.14 * (H / 1.76);
      flare = 0.05;
      break;
    default:
      break;
  }
  const hem = hemY ?? (tucked ? body.y.waist - 0.04 : defaultHem);
  const long = hem < body.y.crotch;
  const eAt = (y, t) => {
    let e = baseE;
    if (!tucked && under) e = Math.max(e, (under + 0.006) * (1 - smooth(body.y.waist + 0.03, body.y.waist + 0.09, y)));
    if (tucked) e = Math.min(e, under > 0 ? under - 0.003 : e);
    if (tucked) e += 0.004 * gauss(y - (body.y.waist + 0.03), 0.03);
    e += 0.0018 * noise3(y * 18, t * 2.2, 3) + (fit !== "slim" ? 0.0025 * Math.max(0, Math.sin(t * 9 + y * 30)) * smooth(body.y.chest, hem, y) : 0);
    return e;
  };
  const yTopFn = necklineTop(body, collar === "hood" ? "crew" : neck);
  const yBot = (t) => hem - (tail && !tucked ? 0.03 * Math.abs(Math.cos(t)) ** 1.4 : 0) - (sub === "kurti" ? 0 : 0);
  const opts = { loose, skirt: long, flare, legPad: tucked ? null : legPad };
  const slitTop = body.y.hip - 0.05;
  const keep = sleeveless
    ? (y, t) => !(y > body.y.chest + 0.03 && Math.abs(Math.sin(t)) > lerp(0.92, 0.5, smooth(body.y.chest + 0.03, body.y.shoulder - 0.005, y)))
    : long
      ? (y, t) => !(y < slitTop && Math.abs(Math.abs(t) - Math.PI / 2) < 0.03)
      : undefined;
  const sh = shell(body, { yBot, yTop: yTopFn, e: eAt, opts, keep, rows: long ? 90 : 64 });
  parts.push({ geo: sh.geo, mat: "main", decal: sub === "graphic tee", photo: true });
  if (sh.edges) parts.push({ geo: sh.edges, mat: "main" });
  const Pfn = (y, t, lift = 0) => hangPoint(body, y, t, eAt(y, t) + lift, opts);

  if (hemRib) {
    const rib = gridGeometry(3, 72, (i, j) => {
      const t = (j / 72) * TAU - Math.PI;
      const y = hem + (0.05 * i) / 3;
      return hangPoint(body, y, t, eAt(y, t) + 0.002 - 0.004 * (1 - i / 3), opts);
    }, { centerCol: 36, inside: [0, hem, 0] });
    parts.push({ geo: rib, mat: "trim" });
  }
  const sleeveE = baseE + (sleeveT < 0.45 && fit !== "slim" ? 0.006 : 0.002);
  const sleeveFlare = sub === "blouse" ? flare : sleeveT < 0.45 ? 0.012 : 0.006;
  if (!sleeveless) {
    for (const side of [1, -1]) {
      const sl = sleeve(body, side, { t1: sleeveT, e: sleeveE, flare: sleeveFlare, folds: sleeveT > 0.6 ? 1 : 0, cuff, rolled: sub === "linen shirt", gather: hemRib ? 0.006 : 0 });
      sl.forEach((p) => parts.push(p.mat === "cuff" ? { ...p, mat: hemRib || collar === "turtle" || sub === "sweater" ? "trim" : "main" } : p));
    }
  }
  if (collar === "shirt") parts.push(...shirtCollar(body, { spread: sub === "formal shirt" ? 1.1 : 0.9, soft: sub === "linen shirt" }));
  if (collar === "polo") parts.push(...shirtCollar(body, { spread: 0.8, points: 0.055, height: 0.026, mat: "trim", soft: true }));
  if (collar === "mandarin") parts.push(...mandarinCollar(body, { gap: 0.1 }));
  if (collar === "rib") parts.push(...ribCollar(body));
  if (collar === "turtle") parts.push(...turtleneckTube(body, "trim"));
  if (collar === "hood") {
    parts.push(...ribCollar(body, { height: 0.01 }));
    parts.push(...hood(body));
    parts.push({ geo: panel(Pfn, { y0: body.y.hip + 0.01, y1: body.y.waist + 0.06, t0: -0.62, t1: 0.62, lift: 0.003, shape: (u, v) => lerp(0.5 - 0.5 * lerp(1, 0.82, v), 0.5 + 0.5 * lerp(1, 0.82, v), u) }), mat: "main" });
    parts.push(seam(Pfn, [[body.y.hip + 0.01, -0.62], [body.y.waist + 0.06, -0.51]], { lift: 0.004, mat: "main", r: 0.002 }));
    parts.push(seam(Pfn, [[body.y.hip + 0.01, 0.62], [body.y.waist + 0.06, 0.51]], { lift: 0.004, mat: "main", r: 0.002 }));
  }
  if (placket) {
    const yTop = placket === "short" ? body.y.neckBase - 0.012 : body.y.neckBase - 0.055;
    const yBottom = placket === "short" ? body.y.chest + 0.05 : placket === "kurta" ? body.y.chest - 0.02 : hem + 0.02;
    parts.push({ geo: panel(Pfn, { y0: yBottom, y1: yTop, t0: -0.045, t1: 0.045, rows: 10, cols: 3, lift: 0.0012 }), mat: placket === "short" ? "trim" : "main" });
    const n = placket === "full" ? 7 : 3;
    const list = [];
    for (let k = 0; k < n; k++) list.push([lerp(yTop - 0.012, yBottom + 0.03, k / Math.max(1, n - 1)), 0]);
    parts.push(buttons(Pfn, placket === "full" && tucked ? list.filter(([y]) => y > body.y.waist) : list, { r: placket === "kurta" ? 0.005 : 0.0048 }));
    if (placket === "full" && !collar) parts.push(seam(Pfn, [[yBottom, 0.03], [yTop, 0.03]]));
  }
  if (sub === "shirt" || sub === "formal shirt") {
    parts.push({ geo: panel(Pfn, { y0: body.y.chest - 0.02, y1: body.y.chest + 0.09, t0: 0.2, t1: 0.52, rows: 5, cols: 6, lift: 0.0018, shape: (u, v) => u }), mat: "main" });
  }
  return { parts, e: eAt, hem, Pfn, collar, neckline: neck, sleeve: sleeveless ? null : { t1: sleeveT, e: sleeveE + sleeveFlare + (cuff ? 0.0035 : 0) } };
}

// ─── Bottoms ──────────────────────────────────────────────────────────────────

const LEG_FIT = {
  jeans: "straight", trousers: "straight", chinos: "slim", joggers: "jogger", "cargo pants": "relaxed", shorts: "shorts",
  leggings: "skinny", "wide-leg pants": "wide", churidar: "churidar", palazzo: "palazzo",
};

function legShell(body, side, { e, fit, legEnd, crease = 0, stack = 0, slimFactor = 1 }) {
  const kneeT = legAtY(body, body.y.knee).t;
  const rKnee = body.legR(kneeT);
  const rThigh = body.legR(0.2);
  const R = (t) => {
    const r = body.legR(t);
    switch (fit) {
      case "skinny": return r + e;
      case "slim": return Math.max(r + e, lerp(rThigh * 0.8, rKnee * 0.92, smooth(0.2, 1, t)) + e) * slimFactor;
      case "jogger": return Math.max(r + e + 0.01, lerp(rThigh * 0.92, rKnee * 0.98, smooth(0.2, 0.9, t)) + e) - 0.016 * smooth(legEnd - 0.12, legEnd - 0.04, t);
      case "relaxed": return Math.max(r + e + 0.006, rKnee + e + 0.012);
      case "shorts": return Math.max(r + e + 0.012, rThigh * 0.92 + e + 0.01);
      case "wide": return Math.max(r + e, lerp(rThigh + e, 0.115 * body.s, smooth(0.15, 1, t)));
      case "palazzo": return Math.max(r + e, lerp(rThigh + e + 0.01, 0.14 * body.s, smooth(0.1, 1, t)));
      case "churidar": return r + e + 0.004 * Math.max(0, Math.sin(t * 160)) * smooth(0.62, 0.8, t);
      default: return Math.max(r + e, rKnee + e + 0.004 * smooth(0.4, 1, t));
    }
  };
  const rows = 64;
  const cols = 32;
  const Pt = (t, a, extra = 0) => {
    const P = sampleLine(body.legPath, t);
    const sk = body.legPoint(side, t, a, 0);
    const rSkin = Math.hypot(sk[0] - P[0] * side, sk[2] - P[2]);
    let r = Math.max(R(t), rSkin + e * 0.85) + extra;
    if (crease) r += crease * 0.0028 * (gauss(Math.sin(a), 0.05) * (Math.cos(a) > 0 ? 1 : 0.6));
    if (stack) r += stack * 0.0035 * Math.max(0, Math.sin(t * 140 + a)) * smooth(legEnd - 0.12, legEnd - 0.02, t);
    r += 0.0015 * noise3(t * 14, a * 1.5, side * 3);
    const sway = fit === "palazzo" || fit === "wide" ? 0.006 * Math.sin(a * 6 + side) * smooth(0.3, 1, t) : 0;
    r += sway + (0.0055 + (fit === "palazzo" ? 0.011 : 0)) * (1 - smooth(0.08, 0.24, t));
    return [P[0] * side + r * Math.sin(a), P[1], P[2] + r * Math.cos(a)];
  };
  const geo = gridGeometry(rows, cols, (i, j) => Pt(lerp(0.02, legEnd, i / rows), (j / cols) * TAU - Math.PI), { centerCol: cols / 2 });
  const ring = [];
  for (let k = 0; k <= cols; k++) ring.push(Pt(legEnd, (k / cols) * TAU - Math.PI, 0.0012));
  const swayPad = fit === "palazzo" || fit === "wide" ? 0.006 : 0;
  const pad = (t) => (t > legEnd + 0.01 ? 0 : R(t) - body.legR(t) + swayPad + (0.0055 + (fit === "palazzo" ? 0.011 : 0)) * (1 - smooth(0.08, 0.24, t)) + 0.0045 + (crease ? 0.003 : 0));
  return { geo, edge: tubeGeometry(ring, 0.0022, { radial: 6, caps: false }), Pt, R, pad };
}

export function buildBottom(body, spec, { e: e0, under = 0, tuckedTop = false } = {}) {
  const sub = spec.sub;
  const parts = [];
  const isSkirt = sub === "skirt" || sub === "midi skirt";
  const waistY = body.y.waist - (sub === "jeans" || sub === "cargo pants" || sub === "shorts" ? 0.03 : sub === "leggings" ? -0.01 : 0.01);
  let e = e0 ?? (sub === "leggings" ? 0.0018 : sub === "jeans" ? 0.006 : sub === "joggers" ? 0.01 : 0.007);
  if (tuckedTop) e = Math.max(e, under + 0.004);
  const H = body.H;
  if (isSkirt) {
    const hemY = sub === "midi skirt" ? body.y.knee - 0.12 * (H / 1.76) : body.y.knee + 0.07 * (H / 1.76);
    const flare = sub === "midi skirt" ? 0.22 : 0.3;
    const folds = 0.011;
    const eAt = (y, t) => e + folds * smooth(body.y.hip, hemY, y) * Math.cos(t * 11 + 0.6) * 0.8;
    const sh = shell(body, { yBot: () => hemY, yTop: () => waistY, e: eAt, opts: { skirt: true, flare }, rows: 56, cols: 120, edge: { bottom: true } });
    parts.push({ geo: sh.geo, mat: "main", photo: true }, { geo: sh.edges, mat: "main" });
    parts.push(...waistband(body, waistY, e + 0.002, { mat: "main", h: 0.03 }));
    return { parts, e: () => e + 0.003, waistY, beltY: waistY - 0.015, skirt: true };
  }
  const fit = LEG_FIT[sub] || "straight";
  const legEnd = fit === "shorts" ? 0.4 : fit === "jogger" ? 0.955 : fit === "churidar" ? 0.97 : 0.965;
  const pelvisE = (y, t) => e + 0.0012 * noise3(y * 20, t * 2, 9) + (fit === "palazzo" ? 0.01 * smooth(body.y.hip, body.y.crotch, y) : 0);
  const pel = shell(body, { yBot: () => body.y.crotch - 0.012, yTop: () => waistY, e: pelvisE, rows: 24, cols: 96, edge: false });
  parts.push({ geo: pel.geo, mat: "main", photo: true });
  const Pfn = (y, t, lift = 0) => hangPoint(body, y, t, pelvisE(y, t) + lift);
  let legPad = null;
  for (const side of [1, -1]) {
    const L = legShell(body, side, { e, fit, legEnd, crease: sub === "trousers" ? 1 : sub === "chinos" ? 0.5 : 0, stack: sub === "jeans" ? 1 : sub === "trousers" ? 0.4 : 0 });
    legPad = sub === "cargo pants" ? (t) => L.pad(t) + 0.012 * smooth(0.27, 0.31, t) * (1 - smooth(0.46, 0.5, t)) : L.pad;
    parts.push({ geo: L.geo, mat: "main", photo: true }, { geo: L.edge, mat: "main" });
    if (fit === "jogger") {
      const cuff = gridGeometry(4, 32, (i, j) => L.Pt(lerp(legEnd - 0.05, legEnd, i / 4), (j / 32) * TAU - Math.PI, 0.0018), { centerCol: 16 });
      parts.push({ geo: cuff, mat: "trim" });
    }
    if (sub === "cargo pants") {
      const pk = gridGeometry(6, 6, (i, j) => L.Pt(lerp(0.32, 0.46, i / 6), side * lerp(1.25, 1.95, j / 6), 0.006 + 0.003 * Math.sin((Math.PI * j) / 6)), { centerCol: 3 });
      const flap = gridGeometry(2, 6, (i, j) => L.Pt(lerp(0.3, 0.33, i / 2), side * lerp(1.22, 1.98, j / 6), 0.011), { centerCol: 3 });
      parts.push({ geo: pk, mat: "main" }, { geo: flap, mat: "main" });
    }
    if (sub === "jeans" || sub === "joggers" || sub === "cargo pants") {
      const pts = [];
      for (let k = 0; k <= 12; k++) pts.push(L.Pt(lerp(0.05, legEnd, k / 12), side * Math.PI * 0.52, 0.0012));
      parts.push({ geo: tubeGeometry(pts, 0.001, { radial: 5 }), mat: sub === "jeans" ? "thread" : "main" });
    }
  }
  parts.push(...waistband(body, waistY, e + 0.002, { mat: fit === "jogger" ? "trim" : "main", loops: sub !== "joggers" && sub !== "leggings" && sub !== "palazzo" && sub !== "churidar", h: sub === "leggings" ? 0.04 : 0.035 }));
  if (sub === "jeans" || sub === "trousers" || sub === "chinos" || sub === "cargo pants" || sub === "shorts") {
    parts.push(seam(Pfn, [[waistY - 0.035, 0.07], [body.y.hip - 0.02, 0.08], [body.y.crotch + 0.02, 0.0]], { mat: sub === "jeans" ? "thread" : "main", r: sub === "jeans" ? 0.001 : 0.0014 }));
    for (const sg of [1, -1]) parts.push(seam(Pfn, [[waistY - 0.035, sg * 0.62], [waistY - 0.07, sg * 0.82], [body.y.hip - 0.005, sg * 1.18]], { mat: sub === "jeans" ? "thread" : "main", r: sub === "jeans" ? 0.001 : 0.0014 }));
    parts.push(buttons(Pfn, [[waistY - 0.018, 0]], { r: 0.0065, mat: sub === "jeans" ? "metal" : "button" }));
  }
  if (sub === "jeans") {
    for (const sg of [1, -1]) {
      const g = panel(Pfn, { y0: body.y.hip - 0.035, y1: body.y.hip + 0.07, t0: sg * (Math.PI - 0.22), t1: sg * (Math.PI - 0.68), rows: 6, cols: 6, lift: 0.002, shape: (u, v) => lerp(0.5 - 0.5 * lerp(0.7, 1, v), 0.5 + 0.5 * lerp(0.7, 1, v), u) });
      parts.push({ geo: g, mat: "main" });
    }
  }
  return { parts, e: pelvisE, waistY, beltY: waistY - 0.017, Pfn, legPad };
}

function waistband(body, y, e, { mat = "main", loops = false, h = 0.035 } = {}) {
  const parts = [];
  const band = gridGeometry(3, 96, (i, j) => hangPoint(body, y - h + (h * i) / 3, (j / 96) * TAU - Math.PI, e), { centerCol: 48, inside: [0, y, 0] });
  parts.push({ geo: band, mat });
  const rimTop = [];
  const rimBot = [];
  for (let k = 0; k <= 96; k++) {
    const t = (k / 96) * TAU - Math.PI;
    rimTop.push(hangPoint(body, y, t, e + 0.001));
    rimBot.push(hangPoint(body, y - h, t, e + 0.001));
  }
  parts.push({ geo: mergeAll([tubeGeometry(rimTop, 0.0016, { radial: 5, caps: false }), tubeGeometry(rimBot, 0.0014, { radial: 5, caps: false })]), mat });
  if (loops) {
    const g = [0.45, -0.45, 1.35, -1.35, Math.PI - 0.35, -(Math.PI - 0.35)].map((t) => {
      const p = hangPoint(body, y - h / 2, t, e + 0.003);
      const b = roundedBox(0.011, h + 0.006, 0.004, 0.0015, [0, 0, 0], 2);
      b.rotateY(Math.atan2(p[0], p[2]));
      b.translate(...p);
      return b;
    });
    parts.push({ geo: mergeAll(g), mat });
  }
  return parts;
}

// ─── One-pieces ───────────────────────────────────────────────────────────────

export function buildOnePiece(body, spec) {
  const sub = spec.sub;
  const parts = [];
  const H = body.H;
  const k = H / 1.76;
  const female = body.female;
  const waistY = body.y.waist;
  let sleeveInfo = null;
  const make = (topSpec, opts) => buildTop(body, { ...spec, ...topSpec }, opts).parts;
  const skirt = ({ hemY, flare, folds = 0.01, n = 11, e = 0.006, from = waistY, pleats = 0, mat = "main" }) => {
    const eAt = (y, t) => {
      let x = e + folds * smooth(body.y.hip, hemY, y) * (0.6 + 0.4 * noise3(t * 3, y * 4, 1)) * Math.cos(t * n + 0.4);
      if (pleats) x += pleats * 0.006 * Math.abs(Math.sin(t * 46)) * (1 - smooth(0.25, 0.6, Math.abs(t))) * smooth(from, from - 0.15, y);
      return x;
    };
    const sh = shell(body, { yBot: () => hemY, yTop: () => from, e: eAt, opts: { skirt: true, flare }, rows: 70, cols: 140, edge: { bottom: true } });
    return [{ geo: sh.geo, mat, photo: true }, { geo: sh.edges, mat }];
  };
  switch (sub) {
    case "bodycon dress": {
      parts.push(...make({ sub: "tank top", fit: "slim" }, { hemY: waistY - 0.01 }));
      parts.push(...skirt({ hemY: body.y.knee + 0.05 * k, flare: -0.04, folds: 0.002, e: 0.004 }));
      break;
    }
    case "maxi dress": {
      parts.push(...make({ sub: "tank top", fit: "regular" }, { hemY: waistY - 0.01 }));
      parts.push(...skirt({ hemY: body.y.ankle + 0.03, flare: 0.17, folds: 0.016, n: 13 }));
      parts.push(...belt(body, waistY + 0.005, 0.012, 0.014, "accent"));
      break;
    }
    case "jumpsuit": {
      parts.push(...make({ sub: "tank top", fit: "regular" }, { hemY: waistY - 0.02 }));
      parts.push(...buildBottom(body, { ...spec, sub: "wide-leg pants" }, { e: 0.007 }).parts);
      parts.push(...belt(body, waistY, 0.012, 0.022, "main"));
      break;
    }
    case "co-ord set": {
      if (female) {
        parts.push(...make({ sub: "crop top" }, {}));
        parts.push(...buildBottom(body, { ...spec, sub: "wide-leg pants" }, {}).parts);
      } else {
        const b = buildBottom(body, { ...spec, sub: "shorts" }, {});
        parts.push(...b.parts);
        parts.push(...make({ sub: "shirt", fit: "relaxed" }, { hemY: body.y.crotch + 0.06 * k, under: 0.008 }).filter((p) => p.mat !== "cuff"));
      }
      break;
    }
    case "saree": {
      const blouse = { ...spec, color: spec.accent, accent: spec.color, pattern: "solid" };
      parts.push(...buildTop(body, { ...blouse, sub: "crop top", fit: "slim" }, {}).parts.map((p) => ({ ...p, mat: p.mat === "main" ? "accent" : p.mat })));
      parts.push(...skirt({ hemY: body.y.ankle - 0.01, flare: 0.05, folds: 0.004, e: 0.006, from: waistY - 0.03, pleats: 1 }));
      parts.push(...pallu(body, spec));
      break;
    }
    case "lehenga": {
      parts.push(...buildTop(body, { ...spec, sub: "crop top", fit: "slim" }, {}).parts);
      parts.push(...skirt({ hemY: body.y.ankle - 0.012, flare: 0.5, folds: 0.03, n: 15, from: waistY - 0.01 }));
      parts.push(...dupatta(body, spec));
      break;
    }
    case "sherwani": {
      const coat = buildTop(body, { ...spec, sub: "kurta", fit: "regular" }, { hemY: body.y.knee - 0.02, over: true });
      parts.push(...coat.parts);
      sleeveInfo = coat.sleeve;
      parts.push(...buildBottom(body, { ...spec, sub: "churidar", color: "#efe8da", pattern: "solid" }, {}).parts.map((p) => ({ ...p, mat: p.mat === "main" ? "cream" : p.mat })));
      break;
    }
    default: {
      parts.push(...make({ sub: "crop top", fit: "slim" }, { hemY: waistY - 0.01 }));
      parts.push(...skirt({ hemY: body.y.knee + 0.04 * k, flare: 0.28, folds: 0.012 }));
    }
  }
  return { parts, sleeve: sleeveInfo };
}

function pallu(body, spec) {
  const s = body.s;
  const width = 0.24 * s;
  const front = [];
  const N = 16;
  for (let k = 0; k <= N; k++) {
    const f = k / N;
    const y = lerp(body.y.hip - 0.02, body.y.shoulder + 0.005, f);
    const t = lerp(-0.85, 1.45, smooth(0, 1, f));
    front.push({ y, t });
  }
  const g1 = gridGeometry(N, 8, (i, j) => {
    const { y, t } = front[i];
    const w = (j / 8 - 0.5) * width;
    const yy = y + w * 0.55;
    return hangPoint(body, Math.min(yy, body.y.neckBase - 0.01), t + (w * 0.4) / (0.16 * s), 0.014 + 0.003 * Math.sin((Math.PI * j) / 8) + 0.004 * Math.max(0, Math.sin(j * 1.6)), { loose: 0.3 });
  }, { centerCol: 4, inside: [0, body.y.chest, 0] });
  const back = gridGeometry(20, 8, (i, j) => {
    const v = i / 20;
    const y = lerp(body.y.shoulder + 0.005, body.y.knee + 0.05, v);
    const w = (j / 8 - 0.5) * width * (1 + 0.25 * v);
    const t = Math.PI * 0.62 + (w / (0.16 * s)) * 0.8;
    const p = y > body.y.crotch ? hangPoint(body, y, t, 0.016 + 0.03 * v, {}) : [Math.sin(t) * 0.2 * s, y, Math.cos(t) * 0.17 * s - 0.03 * v];
    return [p[0], p[1], p[2] - 0.005 * Math.max(0, Math.sin(j * 1.4 + v * 6))];
  }, { centerCol: 4, inside: [0, body.y.chest, 0.05] });
  const border = [];
  for (let i = 0; i <= N; i++) {
    const { y, t } = front[i];
    const w = 0.5 * width;
    border.push(hangPoint(body, Math.min(y + w * 0.55, body.y.neckBase - 0.01), t + (w * 0.4) / (0.16 * s), 0.018, { loose: 0.3 }));
  }
  return [{ geo: g1, mat: "main" }, { geo: back, mat: "main" }, { geo: tubeGeometry(border, 0.004, { radial: 6 }), mat: "gold" }];
}

function dupatta(body, spec) {
  const s = body.s;
  const parts = [];
  const g = gridGeometry(26, 10, (i, j) => {
    const v = i / 26;
    const width = 0.22 * s;
    const w = (j / 10 - 0.5) * width;
    const y = lerp(body.y.shoulder + 0.01, body.y.knee - 0.02, v);
    const t = Math.PI * 0.5 + (w / (0.16 * s)) * 0.6 - 0.15;
    const q = hangPoint(body, Math.max(y, body.y.crotch), t, 0.018 + 0.005 * Math.sin(j * 1.3), {});
    const out = y < body.y.crotch ? 0.04 * smooth(body.y.crotch, body.y.knee, y) : 0;
    return [q[0] + out + 0.004 * Math.sin(v * 12 + j), y, q[2] + 0.006 * Math.sin(j * 1.1 + v * 4)];
  }, { centerCol: 5, inside: [0, body.y.chest, 0] });
  parts.push({ geo: g, mat: "accent" });
  return parts;
}

// ─── Outerwear ────────────────────────────────────────────────────────────────

export function buildOuter(body, spec, { under, legPad = null } = {}) {
  const sub = spec.sub;
  const parts = [];
  const H = body.H;
  const k = H / 1.76;
  const underE = under || (() => 0.008);
  let thick = 0.008;
  let hem = body.y.hip - 0.02 * k;
  let openTop = 0.42;
  let openBottom = 0.08;
  let buttonY = null;
  let sleeves = true;
  let lapel = false;
  let collar = null;
  let rib = false;
  let quilt = 0;
  let zip = false;
  let long = false;
  switch (sub) {
    case "blazer": thick = 0.01; hem = body.y.crotch - 0.01 * k; buttonY = body.y.waist + 0.01; lapel = true; openTop = 0.55; openBottom = 0.35; long = true; break;
    case "coat": thick = 0.014; hem = body.y.knee + 0.02; buttonY = body.y.waist + 0.04; lapel = true; openTop = 0.55; openBottom = 0.12; long = true; break;
    case "trench coat": thick = 0.012; hem = body.y.knee - 0.02; buttonY = body.y.waist + 0.05; lapel = true; openTop = 0.6; openBottom = 0.16; long = true; break;
    case "puffer jacket": thick = 0.026; quilt = 1; zip = true; collar = "stand"; rib = false; openTop = 0.22; openBottom = 0.2; break;
    case "bomber jacket": thick = 0.014; rib = true; zip = true; collar = "rib"; openTop = 0.3; openBottom = 0.26; hem = body.y.waist - 0.06; break;
    case "leather jacket": thick = 0.011; zip = true; collar = "lapel"; openTop = 0.5; openBottom = 0.3; hem = body.y.waist - 0.07; break;
    case "denim jacket": thick = 0.011; collar = "shirt"; openTop = 0.36; openBottom = 0.3; hem = body.y.waist - 0.05; break;
    case "cardigan": thick = 0.008; buttonY = body.y.waist - 0.02; openTop = 0.62; openBottom = 0.08; rib = "edge"; break;
    case "nehru jacket": thick = 0.008; sleeves = false; collar = "mandarin"; openTop = 0.12; openBottom = 0.12; buttonY = hem + 0.03; break;
    case "raincoat": thick = 0.014; collar = "hood"; zip = true; hem = body.y.knee + 0.04; openTop = 0.24; openBottom = 0.24; long = true; break;
    default: thick = 0.011; zip = true; collar = "stand"; openTop = 0.3; openBottom = 0.26; break;
  }
  const eAt = (y, t) => {
    let e = Math.max(underE(y, t), 0.006) + thick;
    if (quilt) e += 0.011 * Math.abs(Math.sin(((y - hem) / 0.085) * Math.PI)) ** 0.6;
    e += 0.002 * noise3(y * 14, t * 2, 5);
    return e;
  };
  const open = (y) => {
    if (buttonY !== null && sub !== "nehru jacket") {
      if (y > buttonY) return lerp(0.035, openTop, smooth(buttonY, body.y.neckBase - 0.02, y) ** 0.9);
      return lerp(0.035, openBottom, smooth(buttonY, hem, y));
    }
    return lerp(openBottom, openTop, smooth(hem, body.y.neckBase, y) ** 2);
  };
  const opts = { loose: sub === "puffer jacket" ? 0.9 : 0.55, skirt: long, flare: long ? 0.06 : 0, legPad };
  const yTop = () => body.y.neckBase + 0.002;
  const sh = shell(body, { yBot: () => hem, yTop, open, e: eAt, opts, rows: long ? 96 : 64, cols: 92, keep: !sleeves ? (y, t) => !(y > body.y.chest + 0.02 && Math.abs(Math.sin(t)) > lerp(0.94, 0.55, smooth(body.y.chest + 0.02, body.y.shoulder, y))) : undefined });
  parts.push({ geo: sh.geo, mat: "main", photo: true });
  if (sh.edges) parts.push({ geo: sh.edges, mat: rib === "edge" ? "trim" : "main" });
  const Pfn = (y, t, lift = 0) => hangPoint(body, y, t, eAt(y, t) + lift, opts);
  if (sleeves) {
    for (const side of [1, -1]) {
      const sl = sleeve(body, side, { t1: 0.985, e: thick + 0.012 + (quilt ? 0.012 : 0), flare: 0.006, folds: 1, cuff: rib ? 0.05 : 0.0, gather: rib === true ? 0.006 : 0 });
      sl.forEach((p) => parts.push(p.mat === "cuff" ? { ...p, mat: "trim" } : p));
      if (quilt) {
        for (let q = 0.16; q < 0.95; q += 0.14) {
          const ring = [];
          for (let a = 0; a <= 24; a++) ring.push(body.armPoint(side, q, (a / 24) * TAU - Math.PI, thick + 0.016));
          parts.push({ geo: tubeGeometry(ring, 0.0025, { radial: 5, caps: false }), mat: "main" });
        }
      }
    }
  }
  if (rib === true) {
    const band = gridGeometry(3, 72, (i, j) => {
      const o = open(hem);
      const t = lerp(o, TAU - o, j / 72);
      const y = hem + (0.055 * i) / 3;
      return hangPoint(body, y, t, eAt(y, t) - 0.004 * (1 - i / 3) + 0.002, opts);
    }, { centerCol: 36, inside: [0, hem, 0] });
    parts.push({ geo: band, mat: "trim" });
  }
  if (lapel) parts.push(...lapels(Pfn, body, { buttonY, topY: body.y.neckBase - 0.025, width: sub === "coat" || sub === "trench coat" ? 0.085 : 0.07, open }));
  if (collar === "shirt") parts.push(...shirtCollar(body, { spread: 1.3, height: 0.036, points: 0.08 }).map((p) => ({ ...p, geo: inflate(p.geo, 1.12, body) })));
  if (collar === "mandarin") parts.push(...mandarinCollar(body, { height: 0.032, gap: 0.14 }));
  if (collar === "rib") parts.push(...mandarinCollar(body, { height: 0.03, gap: 0.3, mat: "trim" }).map((p) => ({ ...p, geo: inflate(p.geo, 1.18, body) })));
  if (collar === "stand") parts.push(...mandarinCollar(body, { height: 0.05, gap: 0.26 }).map((p) => ({ ...p, geo: inflate(p.geo, 1.3, body) })));
  if (collar === "lapel") parts.push(...lapels(Pfn, body, { buttonY: body.y.chest - 0.03, topY: body.y.neckBase - 0.02, width: 0.075, open, notch: false }));
  if (collar === "hood") parts.push(...hood(body).map((p) => ({ ...p, geo: p.mat === "string" ? p.geo : inflate(p.geo, 1.1, body) })));
  if (zip) {
    for (const sg of [1, -1]) {
      const pts = [];
      for (let q = 0; q <= 16; q++) {
        const y = lerp(hem + 0.004, body.y.neckBase - 0.01, q / 16);
        pts.push(Pfn(y, sg * (open(y) + 0.008), 0.001));
      }
      parts.push({ geo: tubeGeometry(pts, 0.0028, { radial: 6, squash: 0.5 }), mat: "zip" });
    }
  }
  if (buttonY !== null) {
    const list = sub === "nehru jacket" ? [0, 1, 2, 3, 4].map((q) => [lerp(body.y.neckBase - 0.04, hem + 0.04, q / 4), 0.04]) : sub === "cardigan" ? [0, 1, 2, 3, 4].map((q) => [lerp(buttonY + 0.12, hem + 0.04, q / 4), 0.045]) : sub === "blazer" ? [[buttonY, 0.06]] : [[buttonY, 0.1], [buttonY - 0.1, 0.1], [buttonY, -0.25], [buttonY - 0.1, -0.25]];
    parts.push(buttons(Pfn, list, { r: sub === "cardigan" ? 0.0055 : 0.0085 }));
  }
  if (sub === "denim jacket") {
    for (const sg of [1, -1]) {
      parts.push({ geo: panel(Pfn, { y0: body.y.chest - 0.02, y1: body.y.chest + 0.07, t0: sg * 0.45, t1: sg * 0.95, rows: 4, cols: 6, lift: 0.002 }), mat: "main" });
      parts.push({ geo: panel(Pfn, { y0: body.y.chest + 0.055, y1: body.y.chest + 0.075, t0: sg * 0.43, t1: sg * 0.97, rows: 2, cols: 6, lift: 0.005 }), mat: "main" });
      parts.push(seam(Pfn, [[hem + 0.01, sg * 0.75], [body.y.chest - 0.02, sg * 0.72]], { mat: "thread" }));
    }
    parts.push(buttons(Pfn, [0, 1, 2, 3, 4].map((q) => [lerp(body.y.neckBase - 0.05, hem + 0.03, q / 4), open(lerp(body.y.neckBase - 0.05, hem + 0.03, q / 4)) + 0.02]), { r: 0.006, mat: "metal" }));
  }
  if (sub === "trench coat") parts.push(...belt(body, body.y.waist + 0.01, eAt(body.y.waist, 1) + 0.004, 0.04, "main", Pfn));
  if (long && sub !== "raincoat") {
    for (const sg of [1, -1]) parts.push({ geo: panel(Pfn, { y0: body.y.hip - 0.05, y1: body.y.hip - 0.035, t0: sg * 0.85, t1: sg * 1.25, rows: 2, cols: 6, lift: 0.0035 }), mat: "main" });
  }
  return { parts, e: eAt, hem, sleeve: sleeves ? { t1: 0.985, e: thick + 0.012 + (quilt ? 0.012 : 0) + 0.006 + (rib ? 0.0022 : 0) } : null };
}

function inflate(geo, k, body) {
  const g = geo.clone();
  const p = g.attributes.position;
  const zc = -0.006 * body.s;
  for (let i = 0; i < p.count; i++) {
    p.setX(i, p.getX(i) * k);
    p.setZ(i, zc + (p.getZ(i) - zc) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** A belt / waist tie around the body at height y, `e` out from the skin, `h` tall. */
export function belt(body, y, e, h, mat = "leather", Pfn) {
  const P = Pfn || ((yy, t, lift = 0) => hangPoint(body, yy, t, e + lift));
  const band = gridGeometry(3, 96, (i, j) => P(y - h / 2 + (h * i) / 3, (j / 96) * TAU - Math.PI, 0.002 + 0.0015 * Math.sin((Math.PI * i) / 3)), { centerCol: 48, inside: [0, y, 0] });
  return [{ geo: band, mat }];
}

/** Angle t on the torso at height y whose surface point sits at horizontal offset x (front half). */
function tAtX(body, y, x) {
  const k = body.torsoKeys(Math.max(y, body.y.crotch));
  const q = clamp(Math.abs(x) / k.hw, 0, 0.999);
  return Math.sign(x) * Math.asin(q ** (k.n / 2));
}

export { hangPoint, legAtY, tAtX };
