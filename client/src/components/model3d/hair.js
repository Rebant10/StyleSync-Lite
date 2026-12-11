import * as THREE from "three";
import { beardRecipe, hairRecipe, hairStyle } from "@shared/grooming.js";
import { clamp, curve, ellipsoid, gauss, gridGeometry, lerp, mergeAll, noise3, rng, smooth, TAU, tubeGeometry } from "./geometry";

// Hair and beard are offsets of the head surface (head-local coords, then moved to head.center).
// Lengths follow the shared grooming recipes, so the "longer / shorter" preview is the real cut at that length.

const HAIRLINE = {
  male: curve([[0, 0.08], [0.35, 0.078], [0.6, 0.066], [0.9, 0.05], [1.1, 0.03], [1.2, -0.012], [1.36, -0.024], [1.46, 0.02], [1.75, 0.03], [2.05, 0.018], [2.3, -0.03], [2.6, -0.068], [Math.PI, -0.076]]),
  female: curve([[0, 0.083], [0.35, 0.081], [0.6, 0.075], [0.9, 0.057], [1.1, 0.036], [1.22, 0.006], [1.36, -0.008], [1.46, 0.02], [1.75, 0.03], [2.05, 0.018], [2.3, -0.03], [2.6, -0.07], [Math.PI, -0.078]]),
};

// Where fades are measured from: the hairline with the notch round the ear bridged over, so the blend runs in level
// bands round the head instead of jumping up behind the sideburn (the sideburns sit below it and fade fully).
const FADE_BASE = curve([[0, 0.08], [0.6, 0.066], [0.9, 0.05], [1.2, 0.026], [1.5, 0.019], [2.05, 0.012], [2.3, -0.03], [2.6, -0.068], [Math.PI, -0.076]]);

const phiOf = (x, z) => Math.abs(Math.atan2(x, z));
/** min(a, b) with the corner rounded over about `k`. */
const softMin = (a, b, k) => (a + b - Math.sqrt((a - b) ** 2 + k * k)) / 2;

// Hair grows out from the crown (high at the back) and lies along the lines running out from it, so locks are
// measured as an angle round that point (across the locks) and the distance from it (along them).
const CROWN = [0, 0.82, -0.57];
const ACROSS = [0, -0.57, -0.82];

function headNormal(head, u, t) {
  if (u < 0.012) return [0, 1, 0];
  const e = 0.003;
  const a = head.surface(Math.min(1.22, u + e), t);
  const b = head.surface(Math.max(0, u - e), t);
  const c = head.surface(u, t + e);
  const d = head.surface(u, t - e);
  const du = new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const dt = new THREE.Vector3(c[0] - d[0], c[1] - d[1], c[2] - d[2]);
  const n = new THREE.Vector3().crossVectors(dt, du).normalize();
  const p = head.surface(u, t);
  if (n.x * p[0] + n.y * p[1] + n.z * p[2] < 0) n.negate();
  return [n.x, n.y, n.z];
}

/** Everything about one haircut on one head: coverage, length and how far the hair stands off the scalp. */
function hairModel(body, styleId, lengthCm, hairType, capped = false, fadeId) {
  const head = body.head;
  const s = head.s;
  const style = hairStyle(styleId);
  const r = hairRecipe(style || styleId, lengthCm ?? undefined, hairType, fadeId);
  const female = body.female;
  const hl = HAIRLINE[female ? "female" : "male"];
  const tex = r.texture || "straight";
  const tie = r.tie || null;
  const tied = Boolean(tie && tie !== "half-up");
  const tubes = ["locs", "twists", "braids"].includes(tex);
  const fringe = tied ? 0 : r.fringe || 0;
  const bangs = r.bangs || 0;
  const layers = r.layers || 0;
  const partX = r.part === "center" ? 0 : r.part === "side" ? 0.034 * s : null;
  const longest = Math.max(r.top, r.sides, r.back);
  const forward = fringe > 0 || ["forward", "messy", "none"].includes(r.sweep);
  const choppy = layers > 0 || r.sweep === "messy";
  // Longer hair lies in longer locks.
  const along = (choppy ? 2.6 : 1.3) * lerp(1, 0.45, smooth(6, 20, r.top));

  /** The lock a head point is in: `v` is 0 in the groove between locks and 1 along a lock's middle, `id` varies lock to lock. */
  const lockAt = (x, y, z) => {
    let px = x / head.rx;
    let py = y / head.ryTop;
    let pz = z / (0.1 * s);
    const l = Math.hypot(px, py, pz) || 1;
    px /= l;
    py /= l;
    pz /= l;
    const th = Math.acos(clamp(py * CROWN[1] + pz * CROWN[2], -1, 1));
    const a = Math.atan2(py * ACROSS[1] + pz * ACROSS[2], px);
    const ca = Math.cos(a) * 12;
    const sa = Math.sin(a) * 12;
    const n = noise3(ca, sa, th * along + 5.1);
    return { v: smooth(0.02, 0.4, Math.abs(n)), id: 0.5 + 0.5 * noise3(ca + 40, sa, th * 1.5), near: smooth(0.12, 0.45, th) };
  };
  // How far lock ends reach past the hairline: hair lying down over the sides and nape always does a little, the
  // front only when it is brushed forward (brushed back, the front edge is roots).
  const tipReach = (phi) => s * Math.min(0.006, 0.0014 * Math.max(0, longest - 0.6)) * lerp(forward ? 1 : 0.25, 1, smooth(0.8, 1.15, phi));
  const edgeAt = (x, y, z, lock = lockAt(x, y, z)) => {
    const phi = phiOf(x, z);
    return hl(phi) * s - tipReach(phi) * lock.v * (0.45 + 0.55 * lock.id);
  };
  const coverage = (x, y, z, lock) => {
    const h = edgeAt(x, y, z, lock);
    return smooth(h - 0.003 * s, h + 0.003 * s, y);
  };
  /** Distance across the scalp to the nearest point of the hairline (metres, negative outside the hair). */
  const hairlineDist = (x, y, z) => {
    const phi = phiOf(x, z);
    const h = hl(phi) * s;
    if (y <= h) return y - h;
    const R = Math.hypot(x, z);
    let best = y - h;
    for (let k = -10; k <= 10; k++) {
      if (!k) continue;
      let p = Math.abs(phi + k * 0.03);
      if (p > Math.PI) p = TAU - p;
      best = Math.min(best, Math.hypot(k * 0.03 * R, y - hl(p) * s));
    }
    return best;
  };

  // Fade: 1 = full length, 0 = fully faded. Height runs from the hairline (0) up the side of the head to
  // where the top begins (1); the fade's `line` is how far up that it blends.
  const fd = r.fade;
  const TOP_Y = 0.085 * s;
  const fadeAt = (x, y, z) => {
    if (!fd) return 1;
    const phi = phiOf(x, z);
    const base = FADE_BASE(phi) * s;
    const v = clamp((y - base) / (TOP_Y - base));
    let line = fd.line;
    let w = smooth(0.82, 1.12, phi);
    if (fd.zone === "drop") line = lerp(line, line * 0.42, smooth(1.75, 2.6, phi));
    if (fd.zone === "temple") w *= 1 - smooth(1.45, 1.75, phi);
    if (fd.zone === "burst") w *= gauss(phi - 1.55, 0.5);
    if (fd.taper) w *= Math.max(gauss(phi - 1.22, 0.2), smooth(2.45, 2.95, phi));
    const k = fd.hard ? smooth(line - 0.018, line + 0.018, v) : smooth(-0.02, line, v) ** 0.85;
    return lerp(1, k, w);
  };
  const fadeFloor = fd ? (fd.skin ? 0 : fd.hard ? 0.25 : fd.taper ? 0.2 : 0.08) : 0;
  const lengthAt = (x, y, z) => {
    let topW = smooth(0.02 * s, 0.085 * s, y);
    if (r.strip) topW *= 1 - smooth(r.strip * s, (r.strip + 0.014) * s, Math.abs(x));
    const backW = smooth(1.7, 2.5, phiOf(x, z));
    const L = lerp(lerp(r.sides, r.back, backW), r.top, topW);
    if (!fd) return L;
    return lerp(Math.min(L, fadeFloor), L, fadeAt(x, y, z));
  };
  // Smooth in L: any kink here shows as a crease along wherever the cut passes that length (e.g. down a fade).
  const standOff = (L) => {
    if (L <= 0.05) return 0;
    if (tied) return 0.0055;
    if (tubes) return softMin(L * 0.12, 0.7, 0.1) * 0.01;
    if (tex === "coily") return softMin(L * 0.85, 9, 1) * 0.01;
    if (tex === "curly") return softMin(L * 0.62, 6.5, 0.8) * 0.01;
    const k = smooth(1.5, 4.5, L);
    return softMin(0.14 * L + lerp(0.2 * L, 0.6, k), lerp(2.3, 1.45, smooth(12, 26, L)), 0.35) * 0.01;
  };
  const fringeCut = (x, y, z, lock) => {
    if (!fringe) return null;
    const phi = phiOf(x, z);
    if (phi > 0.98 || z < 0) return null;
    const h = hl(phi) * s;
    let yc = h - fringe * (0.064 * s) * (bangs ? 1 : 0.86);
    if (!bangs) yc += 0.006 * s * noise3(x * 140, 3, 1);
    // Each lock ends in a point at its own length; blunt bangs only a little.
    if (lock) yc -= (bangs ? 0.0025 : 0.008) * s * lock.v * (0.4 + 0.6 * lock.id);
    if (r.sweep === "side") yc += (x / s) * 0.22 * s;
    if (r.part === "center" || r.sweep === "center") yc += 0.04 * s * (1 - smooth(0, 0.5, phi));
    return lerp(yc, h, smooth(0.62, 0.96, phi));
  };

  /** Scalp-surface offset (metres) at a head point, plus whether it is part of a fringe hanging below the hairline. */
  const offsetAt = (x, y, z) => {
    const lock = lockAt(x, y, z);
    const cov = coverage(x, y, z, lock);
    const L = lengthAt(x, y, z);
    let d = standOff(L) * Math.sqrt(cov);
    // Hair grows out of the hairline and lies back, so it builds up from nothing over the first centimetre or two
    // instead of starting in a ledge (round the sideburns and temple corners too), and the scalp shows through the
    // first few millimetres.
    const phi0 = phiOf(x, z);
    const dist = hairlineDist(x, y, z);
    // Under a fringe the hair carries on over the hairline, so there is no edge there.
    const over = fringe ? 1 - smooth(0.8, 0.97, phi0) : 0;
    const rise = Math.max(over, smooth(-0.004 * s, lerp(0.024, 0.013, smooth(0.5, 1.2, phi0)) * s, dist));
    const edge = lerp(0.4, 1, Math.max(over, smooth(-0.004 * s, 0.012 * s, dist)));
    // Grooves between locks; long hair lies smoother, faded and buzzed parts have none.
    const groove = tied || tubes || tex === "spiky" || tex === "coily" || tex === "curly"
      ? 0
      : (choppy ? 0.42 : 0.34) * smooth(0.6, 3, L) * (1 - 0.72 * smooth(7, 18, L)) * lock.near;
    const g = 1 - groove * (1 - lock.v) + (choppy ? 0.18 : 0.08) * groove * (lock.id - 0.5);
    const cut = fringeCut(x, y, z, lock);
    // Fades out before fringeCut's 0.98 rad limit; stopping there in one step leaves a staircase along the grid.
    const fw = cut === null ? 0 : smooth(cut - 0.004 * s, cut + 0.004 * s, y) * (1 - smooth(0.995, 0.9995, cov)) * (1 - smooth(0.8, 0.97, phiOf(x, z)));
    const inFringe = fw > 0.5;
    if (!tied && !tubes) {
      const phi = phiOf(x, z);
      const strip = r.strip ? 1 - smooth(r.strip * s, (r.strip + 0.014) * s, Math.abs(x)) : 1;
      d += (r.lift || 0) * Math.min(r.top, 12) * 0.0032 * gauss(phi, 0.75) * smooth(0.03 * s, 0.085 * s, y) * smooth(-0.05 * s, 0.06 * s, z) * cov * strip;
      if (r.ridge) d += r.top * 0.0035 * gauss(x, 0.022 * s) * smooth(0.03 * s, 0.1 * s, y) * cov;
      if (partX !== null && longest > 3) {
        const g = gauss(x - partX, 0.0032 * s) * smooth(0.03 * s, 0.07 * s, y) * smooth(-0.07 * s, 0.03 * s, z);
        d *= 1 - 0.55 * g;
        if (partX > 0 && x < partX) d *= 1 + 0.1 * smooth(0.03 * s, 0.08 * s, y);
      }
      const P = [x / s, y / s, z / s];
      // Raised to a power so each spike narrows to a point instead of a round bump.
      if (tex === "spiky") d *= 0.6 + 2.2 * Math.max(0, noise3(P[0] * 60, P[1] * 60, P[2] * 60)) ** 1.8;
      else if (tex === "coily" || tex === "curly") d *= 1 + 0.16 * noise3(P[0] * 40, P[1] * 40, P[2] * 40) + 0.08 * noise3(P[0] * 110, P[1] * 110, P[2] * 110);
      else if (L > 2) d *= 1 + (0.06 + 0.12 * layers + (r.sweep === "messy" ? 0.12 : 0)) * noise3(P[0] * 22, P[1] * 22, P[2] * 22);
      // Longer straight or wavy hair lies flat on the sides and back instead of standing out, and thins to its ends at the
      // hairline rather than stopping in a thick ledge over the ear.
      if (tex !== "coily" && tex !== "curly") {
        d *= lerp(1, 0.48, smooth(5, 12, L) * (1 - smooth(0.03 * s, 0.085 * s, y)));
        if (L > 2.5 && phi > 0.9) {
          const h = hl(phi) * s;
          d *= lerp(1, smooth(h - 0.004 * s, h + 0.004 * s + Math.min(0.024, (L - 2.5) * 0.0028) * s, y), smooth(0.9, 1.25, phi));
        }
      }
    }
    d *= lerp(0.06, 1, rise ** 0.8) * g;
    if (fw > 0) {
      // A fringe thins to its tips rather than ending in a slab.
      const tip = smooth(cut, cut + 0.022 * s, y);
      const full = (0.0045 + 0.003 * fringe + (longest > 12 ? 0.003 : 0)) * lerp(0.3, 1, tip) * g;
      d = lerp(d, Math.max(d, full), fw);
    }
    if (r.flatTop) d = Math.min(d, Math.max(0, head.ryTop + standOff(r.top) * 0.8 - y) + 0.002);
    if (capped && y > head.ryTop * 0.24) d = Math.min(d, 0.0045);
    // Where a fade takes the hair down to almost nothing the cap sinks into the scalp, so the skin tint shows the blend.
    const vis = fd ? cov * smooth(fd.skin || fd.hard ? 0.3 : 0.2, 0.55, L) : cov;
    // Grooves are in shadow between the locks.
    const shade = 1 - 0.65 * groove * (1 - lock.v);
    return { d: d + 0.0007 * Math.max(smooth(0.005, 0.03, vis), fw), cov: vis, inFringe, fw, L, edge, shade };
  };

  const scalpTint = (x, y, z) => {
    // Wider and thinner at the edge than the hair itself: the head mesh is coarser, and a hard edge there shows as steps.
    const dist = hairlineDist(x, y, z);
    const cov = smooth(-0.004 * s, 0.006 * s, dist) * lerp(0.55, 1, smooth(0, 0.014 * s, dist));
    if (cov < 0.01) return 0;
    const L = lengthAt(x, y, z);
    let dens = L < 0.1 ? 0.12 : clamp(0.38 + L * 0.5, 0, 0.92);
    if (fd) {
      const k = fadeAt(x, y, z);
      // Below an undercut's line the hair is clipped short, not shaved; a skin fade really goes to skin.
      dens = fd.hard ? lerp(0.5, 0.92, k) : lerp(fd.skin ? 0.02 : 0.3, 0.92, k ** 0.6);
    }
    return cov * dens;
  };

  return { head, s, r, tex, tie, tied, tubes, longest, coverage, lengthAt, standOff, offsetAt, scalpTint, styleId, female };
}

// ─── Cap: the hair lying on the scalp ─────────────────────────────────────────

function capGeometry(hm) {
  const { head } = hm;
  const rows = 150;
  const cols = 220;
  const U = 0.8;
  const W = cols + 1;
  const pts = new Array((rows + 1) * W);
  const live = new Uint8Array((rows + 1) * W);
  // Per vertex: the bare scalp point under it and how much hair (vs. scalp showing through) it reads as.
  const under = new Array((rows + 1) * W);
  for (let i = 0; i <= rows; i++) {
    const u = (i / rows) * U;
    for (let j = 0; j <= cols; j++) {
      const t = (j / cols) * TAU - Math.PI;
      const p = head.surface(u, t);
      const o = hm.offsetAt(p[0], p[1], p[2]);
      const n = headNormal(head, u, t);
      const d = lerp(-0.0025, o.d, Math.max(smooth(0.02, 0.5, o.cov), smooth(0.02, 0.6, o.fw)));
      pts[i * W + j] = [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d];
      live[i * W + j] = o.cov > 0.02 || o.fw > 0.02 ? 1 : 0;
      under[i * W + j] = [p, u, t, Math.max(smooth(0.2, 0.7, o.cov) * o.edge, o.fw) * smooth(0.1, 1.6, o.L), o.shade];
    }
  }
  const [cx, cy, cz] = head.center;
  const geo = gridGeometry(rows, cols, (i, j) => {
    const p = pts[i * W + j];
    return [p[0] + cx, p[1] + cy, p[2] + cz];
  }, {
    centerCol: cols / 2,
    inside: head.center,
    keep: (i, j) => live[i * W + j] || live[i * W + j + 1] || live[(i + 1) * W + j] || live[(i + 1) * W + j + 1],
  });
  // Short, faded and thinning hair lets the (tinted) scalp show, so the colour runs from the scalp's to the hair's;
  // that is what makes a fade a gradient and the hairline soft rather than a cut-out edge.
  geo.userData.colorize = overSkin(under);
  return geo;
}

/** Colours a shell vertex by vertex from `under[k] = [head point, u, t, amount of hair]`. */
const overSkin = (under) => (g, skinAt, tone) => {
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let k = 0; k < pos.count; k++) {
    const [p, u, t, amount, shade = 1] = under[k];
    const a = skinAt(p[0], p[1], p[2], u, t);
    const b = tone(pos.getX(k), pos.getY(k), pos.getZ(k));
    // Linear-light mixes of skin and dark hair look far too light (and orange) half way; this matches what the eye sees.
    const m = 1 - (1 - amount) ** 2.2;
    col.set([lerp(a[0], b[0] * shade, m), lerp(a[1], b[1] * shade, m), lerp(a[2], b[2] * shade, m)], k * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
};

/** Hair colour with slow lighter/darker variation between locks (linear RGB). */
const toneOf = (hair) => (x, y, z) => {
  const k = 1 + 0.18 * noise3(x * 24, y * 24, z * 24) + 0.08 * noise3(x * 85 + 3.1, y * 85, z * 85);
  return [hair[0] * k, hair[1] * k, hair[2] * k];
};

/** Colours every part (each one's own way, or plain hair colour) and merges them. */
function colorParts(parts, skinAt, hair) {
  const tone = toneOf(hair);
  for (const g of parts) {
    if (!g) continue;
    if (g.userData.colorize) {
      g.userData.colorize(g, skinAt, tone);
      continue;
    }
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let k = 0; k < pos.count; k++) col.set(tone(pos.getX(k), pos.getY(k), pos.getZ(k)), k * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  }
  const merged = mergeAll(parts);
  // The strand highlight needs a steady tangent; one derived per pixel from UV derivatives breaks into lines.
  if (merged.index && merged.attributes.uv) merged.computeTangents();
  return merged;
}

// ─── Hanging hair ─────────────────────────────────────────────────────────────

/** Lets a strand fall under gravity from `start`, sliding over the head, neck and shoulders. */
function hang(body, start, length, { step = 0.008, gap = 0.012, drift, dir0, stiff = 0, gapGrow = 0, clothes = 0 } = {}) {
  const pts = [start.slice()];
  let p = start.slice();
  const n = Math.max(2, Math.ceil(length / step));
  const st = length / n;
  let dir = dir0 ? new THREE.Vector3(...dir0).normalize() : new THREE.Vector3(0, -1, 0);
  for (let k = 1; k <= n; k++) {
    const g = new THREE.Vector3(0, -1, 0);
    dir.lerp(g, 1 - stiff).normalize();
    const dr = drift ? drift(p, k / n) : [0, 0, 0];
    const q = [p[0] + dir.x * st + dr[0] * st, p[1] + dir.y * st + dr[1] * st, p[2] + dir.z * st + dr[2] * st];
    const o = body.pushOut(q, gap + gapGrow * (k / n), clothes);
    const moved = new THREE.Vector3(o[0] - p[0], o[1] - p[1], o[2] - p[2]);
    if (moved.lengthSq() > 1e-12) {
      moved.normalize();
      dir = dir.clone().lerp(moved, 0.5).normalize();
    }
    p = o;
    pts.push(p.slice());
  }
  return pts;
}

/**
 * Long-hair strand: falls from `start`, and from the nape down is steered either behind the back or in
 * front of the shoulder (never sliding sideways along it), then follows the body's curve.
 */
function fallPath(body, start, length, { step = 0.008, gap = 0.012, gapGrow = 0, clothes = 0, front = false, spread = 1, aim = null } = {}) {
  const head = body.head;
  const nape = head.center[1] - head.ryBot * 0.45;
  const pts = [start.slice()];
  let p = start.slice();
  const n = Math.max(2, Math.ceil(length / step));
  const st = length / n;
  for (let k = 1; k <= n; k++) {
    const g = typeof gap === "function" ? gap(k / n) : gap + gapGrow * (k / n);
    let q = [p[0], p[1] - st, p[2]];
    if (q[1] < nape) {
      const yy = clamp(q[1], body.y.crotch + 0.02, body.y.neckBase - 0.004);
      const kk = body.torsoKeys(yy);
      const w = smooth(nape, nape - 0.07, q[1]);
      if (front) {
        const zT = kk.df * 0.85 + g + clothes;
        const xT = clamp(q[0], -kk.hw * 0.72, kk.hw * 0.72);
        q = [lerp(q[0], xT, 0.3 * w), q[1], lerp(q[2], Math.max(q[2], zT), 0.35 * w)];
      } else {
        const zT = -(kk.db + g + clothes);
        const xT = clamp(aim ?? q[0] * spread, -kk.hw * 0.8, kk.hw * 0.8);
        q = [lerp(q[0], xT, 0.22 * w), q[1], lerp(q[2], Math.min(q[2], zT), 0.32 * w)];
      }
    }
    p = body.pushOut(q, g, clothes);
    pts.push(p.slice());
  }
  return pts;
}

/** A point on the outer cap surface (world coords) above head param (u, t). */
function capPoint(hm, u, t, extra = 0) {
  const { head } = hm;
  const p = head.surface(u, t);
  const o = hm.offsetAt(p[0], p[1], p[2]);
  const n = headNormal(head, u, t);
  const d = o.d + extra;
  const [cx, cy, cz] = head.center;
  return [p[0] + n[0] * d + cx, p[1] + n[1] * d + cy, p[2] + n[2] * d + cz];
}

function curtainGeometry(body, hm, { from, to, lengthFn, u0 = 0.37, rows = 46, front = false }) {
  const cols = Math.max(8, Math.round(Math.abs(to - from) * 26));
  const cs = [];
  const lens = [];
  for (let j = 0; j <= cols; j++) {
    let t = lerp(from, to, j / cols);
    if (t > Math.PI) t -= TAU;
    if (t < -Math.PI) t += TAU;
    cs.push(t);
    lens.push(Math.max(0, lengthFn(t)));
  }
  const Lmax = Math.max(...lens);
  if (Lmax < 0.015) return null;
  const tex = hm.tex;
  const amp = tex === "wavy" ? 0.007 : tex === "curly" || tex === "coily" ? 0.012 : 0.002;
  const wl = tex === "wavy" ? 0.07 : 0.036;
  const grow = tex === "curly" || tex === "coily" ? 0.1 : tex === "wavy" ? 0.03 : 0.012;
  const columns = cs.map((t, j) => {
    const start = capPoint(hm, u0, t, -0.003);
    const ew = smooth(0, 0.45, (Math.min(j, cols - j) / cols) * Math.abs(to - from));
    const full = Math.max(0.01, hm.standOff(hm.lengthAt(0, 0, -1)) + 0.0025);
    const target = lerp(0.0045, full, ew);
    // Starts just under the cap's surface and only then swings out to its full depth, so its top edge
    // tucks under the hair above instead of standing out as a slab.
    const sp = hm.head.surface(u0, t);
    const g0 = Math.min(target, Math.max(0.002, hm.offsetAt(sp[0], sp[1], sp[2]).d - 0.003));
    const gap = (f) => lerp(g0, target, smooth(0, Math.min(1, 0.09 / Lmax), f)) + grow * Lmax * ew * f;
    const aim = front ? null : (Math.sin(t) / Math.sin(1.0)) * 0.15 * hm.s;
    const raw = fallPath(body, start, Lmax, { clothes: hm.clothes, step: Lmax / rows, gap, front, aim });
    return raw.map((p, i) => {
      const f = i / rows;
      const w = (0.5 + 0.5 * Math.sin((f * Lmax * TAU) / wl + t * 3.1)) * amp * smooth(0, 0.15, f) * lerp(0.2, 1, ew);
      const ox = p[0];
      const oz = p[2] - 0.0;
      const l = Math.hypot(ox, oz) || 1;
      return [p[0] + (ox / l) * w, p[1], p[2] + (oz / l) * w];
    });
  });
  const along = (col, len) => {
    const f = clamp(len / Lmax, 0, 1) * rows;
    const i0 = Math.min(rows - 1, Math.floor(f));
    const k = f - i0;
    const a = col[i0];
    const b = col[i0 + 1];
    return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  };
  // The front edges start a little lower the nearer they are to the face, so the curtain sweeps back from the
  // face instead of ending in a square corner where it comes out from under the cap.
  const sweep = (j) => 0.06 * smooth(0.5, 0, (Math.min(j, cols - j) / cols) * Math.abs(to - from));
  return gridGeometry(rows, cols, (i, j) => along(columns[j], Math.min(Math.max((i / rows) * Lmax, sweep(j)), lens[j])), {
    centerCol: cols / 2,
    keep: (i, j) => Math.min(lens[j], lens[j + 1]) > 0.004 || (i / rows) * Lmax < Math.max(lens[j], lens[j + 1]),
    inside: [0, hm.head.center[1] - 0.15, -0.02],
  });
}

const HANG0 = 0.06;

function longHair(body, hm) {
  const { r } = hm;
  const out = [];
  const hs = r.sides * 0.01 - HANG0;
  const hb = r.back * 0.01 - HANG0;
  if (Math.max(hs, hb) < 0.015) return out;
  const layers = r.layers || 0;
  // Once the top is long enough to reach the jaw it parts and falls beside the face, so the curtain starts nearer the front.
  const frame = (r.bangs ? 0.5 : 1) * smooth(14, 30, r.top);
  const from = lerp(1.12, 0.66, frame);
  const lengthFn = (t) => {
    const a = Math.abs(t);
    let L = lerp(hs, hb, smooth(1.5, 2.6, a));
    if (a < 1.05) L = lerp(L, Math.min(L, r.top * 0.01 - HANG0 - 0.04), smooth(1.05, 0.7, a));
    L *= 1 - 0.32 * layers * (1 - smooth(1.05, 2.2, a));
    L *= 1 - (0.03 + 0.05 * layers) * Math.abs(noise3(t * 4, 1.7, 0.3)) - (0.04 + 0.06 * layers) * Math.abs(noise3(t * 19, 0.4, 2.1));
    return L;
  };
  // Falls from high on the head, where the cap is already as deep as the curtain, so the two read as one mass of
  // hair; the extra arc over the head keeps the ends where the cut length puts them.
  const u0 = 0.27;
  const over = (0.37 - u0) * Math.PI * hm.head.ryTop;
  out.push(curtainGeometry(body, hm, { from, to: TAU - from, lengthFn: (t) => lengthFn(t) + over, u0 }));
  return out.filter(Boolean);
}

// ─── Ties: ponytails, buns, braids, puffs ────────────────────────────────────

const braidProfile = (freq) => (t, a) => 0.84 + 0.24 * Math.abs(Math.sin(t * freq * Math.PI + (Math.sin(a) > 0 ? 0 : Math.PI / 2)));

function lumpy(geo, amp, freq, seed = 0) {
  const p = geo.attributes.position;
  const c = new THREE.Vector3();
  geo.computeBoundingSphere();
  c.copy(geo.boundingSphere.center);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = v.clone().sub(c);
    const k = 1 + amp * noise3(v.x * freq + seed, v.y * freq, v.z * freq);
    v.copy(c).addScaledVector(d, k);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function ringAround(center, axis, radius, tube = 0.0035) {
  const g = new THREE.TorusGeometry(radius, tube, 8, 24);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...axis).normalize());
  g.applyQuaternion(q);
  g.translate(...center);
  return g;
}

function ties(body, hm) {
  const { r, s, head } = hm;
  const hair = [];
  const bands = [];
  const tie = r.tie;
  if (!tie) return { hair, bands };
  const tailLen = (k = 0.11) => Math.max(0.06, r.back * 0.01 - k);
  if (tie === "pony-high" || tie === "pony-low") {
    const u = tie === "pony-high" ? 0.27 : 0.6;
    const base = capPoint(hm, u, Math.PI, 0.002);
    const out = tie === "pony-high" ? [0, 0.35, -1] : [0, -0.4, -1];
    const pts = hang(body, base, tailLen(tie === "pony-high" ? 0.1 : 0.13), { clothes: hm.clothes, step: 0.01, gap: 0.016, dir0: out, stiff: tie === "pony-high" ? 0.86 : 0.6 });
    const swell = (t) => (0.011 + 0.014 * Math.sin(Math.PI * Math.min(1, t * 2.2 + 0.15)) * (1 - 0.6 * t) + 0.004 * (1 - t)) * s;
    hair.push(tubeGeometry(pts, swell, { radial: 14, squash: 0.85 }));
    bands.push(ringAround(pts[1], [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]], 0.012 * s, 0.004 * s));
  } else if (tie === "bun-top" || tie === "bun-low") {
    const u = tie === "bun-top" ? 0.16 : 0.58;
    const n = headNormal(head, u, Math.PI);
    const R = (tie === "bun-top" ? 0.04 : 0.038) * s * clamp(0.75 + r.back * 0.008, 0.85, 1.25);
    const c = capPoint(hm, u, Math.PI, R * 0.6);
    const g = ellipsoid(R, R * (tie === "bun-low" ? 0.78 : 0.88), R * 0.9, c, { w: 28, h: 20 });
    const messy = hm.styleId === "messy-bun" || hm.styleId === "man-bun";
    lumpy(g, messy ? 0.16 : 0.06, messy ? 90 : 160);
    hair.push(g);
    bands.push(ringAround([c[0] - n[0] * R * 0.55, c[1] - n[1] * R * 0.55, c[2] - n[2] * R * 0.55], n, R * 0.62, 0.0035 * s));
    if (messy) {
      const rr = rng(4);
      for (let k = 0; k < 4; k++) {
        const t = (k % 2 ? 1 : -1) * (0.9 + rr() * 0.25);
        const st = capPoint(hm, 0.34, t, 0.001);
        hair.push(tubeGeometry(hang(body, st, 0.07 + rr() * 0.05, { step: 0.008, gap: 0.006, clothes: hm.clothes }), (q) => (0.0028 - 0.002 * q) * s, { radial: 6 }));
      }
    }
  } else if (tie === "buns-two") {
    const R = 0.031 * s * clamp(0.75 + r.back * 0.008, 0.85, 1.2);
    for (const sg of [1, -1]) {
      const t = sg * 1.72;
      const n = headNormal(head, 0.2, t);
      const c = capPoint(hm, 0.2, t, R * 0.6);
      hair.push(lumpy(ellipsoid(R, R * 0.9, R * 0.92, c, { w: 24, h: 18 }), 0.07, 150, sg));
      bands.push(ringAround([c[0] - n[0] * R * 0.55, c[1] - n[1] * R * 0.55, c[2] - n[2] * R * 0.55], n, R * 0.6, 0.0032 * s));
    }
  } else if (tie === "puff") {
    const R = (0.034 + r.top * 0.0032) * s;
    const n = headNormal(head, 0.2, Math.PI);
    const c = capPoint(hm, 0.2, Math.PI, R * 0.62);
    hair.push(lumpy(ellipsoid(R, R * 0.9, R, c, { w: 30, h: 22 }), 0.12, 70));
    bands.push(ringAround([c[0] - n[0] * R * 0.6, c[1] - n[1] * R * 0.6, c[2] - n[2] * R * 0.6], n, R * 0.45, 0.004 * s));
  } else if (tie === "half-up") {
    const n = headNormal(head, 0.36, Math.PI);
    const c = capPoint(hm, 0.36, Math.PI, 0.012 * s);
    hair.push(lumpy(ellipsoid(0.026 * s, 0.02 * s, 0.018 * s, c, { w: 20, h: 14 }), 0.1, 140));
    bands.push(ringAround(c, n, 0.012 * s, 0.003 * s));
  } else if (tie === "braid-side" || tie === "braids-two") {
    const sides = tie === "braid-side" ? [1] : [1, -1];
    for (const sg of sides) {
      const start = capPoint(hm, 0.55, sg * 2.05, 0.002);
      const L = tailLen(tie === "braid-side" ? 0.12 : 0.14);
      const neckTop = head.center[1] - head.ryBot * 0.5;
      const pts = hang(body, start, L, {
        clothes: hm.clothes,
        step: 0.01,
        gap: 0.018,
        drift: (p) => (p[1] < neckTop && p[1] > body.y.chest - 0.02 ? [sg * 0.08, 0, 0.75] : [0, 0, 0]),
      });
      const R = (tie === "braid-side" ? 0.017 : 0.013) * s;
      hair.push(tubeGeometry(pts, (t) => R * (1 - 0.5 * smooth(0.6, 1, t)), { radial: 14, profile: braidProfile(L / 0.018) }));
      const end = pts[pts.length - 1];
      const prev = pts[pts.length - 3];
      bands.push(ringAround(end, [end[0] - prev[0], end[1] - prev[1], end[2] - prev[2]], R * 0.55, 0.003 * s));
      hair.push(tubeGeometry([end, [end[0], end[1] - 0.025, end[2] + 0.004]], (t) => R * (0.6 - 0.5 * t), { radial: 10 }));
    }
  }
  return { hair, bands };
}

// ─── Locs, twists and box braids ──────────────────────────────────────────────

function strandTubes(body, hm) {
  const { head, s, tex, r } = hm;
  const rr = rng(21);
  const geos = [];
  const N = tex === "braids" ? 110 : tex === "locs" ? 72 : 84;
  let tries = 0;
  while (geos.length < N && tries < N * 30) {
    tries++;
    const u = 0.02 + rr() * 0.72;
    const t = rr() * TAU - Math.PI;
    const p = head.surface(u, t);
    if (hm.coverage(p[0], p[1], p[2]) < 0.7) continue;
    const top = smooth(0.02 * s, 0.085 * s, p[1]);
    if (tex === "twists" && top < 0.35) continue;
    if (tex === "braids" && Math.abs(p[0]) < 0.006 * s && p[2] > -0.02 * s && p[1] > 0.04 * s) continue;
    const L = hm.lengthAt(p[0], p[1], p[2]) * 0.01 * (0.85 + rr() * 0.25);
    if (L < 0.02) continue;
    const n = headNormal(head, u, t);
    const root = capPoint(hm, u, t, -0.002);
    const stiff = tex === "twists" ? 0.93 : tex === "locs" ? 0.55 : 0.4;
    const pts = L > 0.13
      ? fallPath(body, root, L, { clothes: hm.clothes, step: 0.01, gap: 0.008 + 0.006 * rr(), front: Math.abs(t) < 0.75 && rr() < 0.5, spread: 0.9 })
      : hang(body, root, L, { clothes: hm.clothes, step: 0.01, gap: 0.008 + 0.006 * rr(), dir0: [n[0], n[1] + (tex === "twists" ? 0.4 : 0), n[2]], stiff });
    const R = (tex === "braids" ? 0.0034 : tex === "locs" ? 0.0048 : 0.0042) * s * (0.85 + rr() * 0.3);
    const profile = tex === "locs" ? (q, a) => 1 + 0.12 * Math.sin(q * 40 + a * 2) : tex === "twists" ? (q, a) => 1 + 0.28 * Math.cos(2 * a + q * L * 700) : braidProfile(L / 0.009);
    geos.push(tubeGeometry(pts, (q) => R * (tex === "twists" ? 1 - 0.3 * q : 1 - 0.25 * smooth(0.8, 1, q)), { radial: 7, profile }));
  }
  if (r.tie) return geos;
  return geos;
}

// ─── Public: hair ─────────────────────────────────────────────────────────────

/**
 * Builds the haircut: `build(skinAt, hair)` returns the coloured geometry (world coords), given the bare head's
 * colour at a head point and the hair colour (linear RGB); `scalpTint` is for the head mesh under it.
 */
export function buildHair(body, { style, length, hairType, clothes = 0, capped = false, fade } = {}) {
  const hm = hairModel(body, style, length, hairType, capped, fade);
  if (capped && ["bun-top", "buns-two", "puff", "half-up", "pony-high"].includes(hm.tie)) hm.r = { ...hm.r, tie: "pony-low" };
  hm.clothes = clothes;
  const parts = [];
  if (hm.longest > 0.12) parts.push(capGeometry(hm));
  if (!hm.tied && !hm.tubes) parts.push(...longHair(body, hm));
  if (hm.tubes) parts.push(...strandTubes(body, hm));
  const t = ties(body, hm);
  parts.push(...t.hair);
  return {
    build: (skinAt, hair) => colorParts(parts, skinAt, hair),
    bands: t.bands.length ? mergeAll(t.bands) : null,
    scalpTint: hm.scalpTint,
    offset: (x, y, z) => hm.offsetAt(x, y, z).d,
    recipe: hm.r,
    texture: hm.tex,
  };
}

// ─── Beard ───────────────────────────────────────────────────────────────────

const band = (v, a, b, soft) => smooth(a - soft, a + soft, v) * (1 - smooth(b - soft, b + soft, v));

/** Beard density (0–1.5 × style length) at a head point. */
function beardDensity(zones, u, t, x, y, s) {
  const nx = Math.abs(x) / s;
  const ny = y / s;
  const at = Math.abs(t);
  const z = (k) => zones[k] || 0;
  const front = 1 - smooth(0.6, 0.85, at);
  const lips = 1 - smooth(0.85, 1.2, (nx / 0.0255) ** 2 + ((ny + 0.068) / 0.0098) ** 2);
  let v = 0;
  if (z("moustache")) {
    const thin = z("tache") && z("tache") < 1 ? 0.5 : 1;
    const top = -0.0605 + (thin < 1 ? 0.007 : 0.0145);
    v = Math.max(v, z("moustache") * band(ny, -0.0607, top, 0.0018) * (1 - smooth(0.028, 0.034, nx)) * front);
    if (!z("tacheGap") && z("chin")) v = Math.max(v, Math.min(z("moustache"), z("chin")) * band(nx, 0.02, 0.034, 0.003) * band(ny, -0.09, -0.056, 0.003));
  }
  if (z("tache") === 2) v = Math.max(v, z("moustache") * band(nx, 0.022, 0.033, 0.002) * smooth(-0.056, -0.06, ny) * (1 - smooth(0.98, 1.02, u)));
  if (z("soul")) v = Math.max(v, z("soul") * (1 - smooth(0.007, 0.011, nx)) * band(ny, -0.092, -0.0815, 0.002));
  if (z("chin")) v = Math.max(v, z("chin") * (1 - smooth(0.026, 0.038, nx)) * smooth(-0.084, -0.091, ny) * (1 - smooth(1.1, 1.16, u)) * front);
  if (z("jaw")) v = Math.max(v, z("jaw") * smooth(0.84, 0.89, u) * (1 - smooth(1.06, 1.12, u)) * (1 - smooth(1.46, 1.6, at)));
  if (z("cheeks")) {
    const cl = lerp(0.8, 0.6, smooth(0.4, 1.4, at));
    v = Math.max(v, z("cheeks") * smooth(cl - 0.03, cl + 0.03, u) * (1 - smooth(1.46, 1.6, at)) * smooth(0.22, 0.4, at) * (1 - smooth(1.08, 1.14, u)));
  }
  // Sideburns thin out towards the temple, where they meet the haircut.
  if (z("sideburns")) v = Math.max(v, z("sideburns") * band(at, 1.28, 1.54, 0.06) * band(u, 0.43, 0.9, 0.02) * lerp(0.3, 1, smooth(0.45, 0.72, u)));
  if (z("jawSpan")) v *= 1 - smooth(z("jawSpan") - 0.07, z("jawSpan") + 0.07, at);
  if (z("neck")) v = Math.max(v, z("neck") * smooth(1.04, 1.09, u) * (1 - smooth(1.14 + 0.05 * z("neck"), 1.21, u)) * (1 - smooth(1.3, 1.5, at)));
  return v * (1 - lips);
}

/** Beard: a shell wherever it is 7 mm+, plus a stubble tint for the skin under it (or on its own for short stubble). */
export function buildBeard(body, { style, mm, fade } = {}) {
  const rec = beardRecipe(style, mm, fade);
  if (!rec) return null;
  const head = body.head;
  const s = head.s;
  const zones = rec.zones;
  const L = rec.mm;
  const fd = rec.fade;
  const density = (u, t, x, y) => {
    let v = beardDensity(zones, u, t, x, y, s);
    if (fd && v > 0) v *= lerp(1, lerp(fd.skin ? 0 : 0.25, 1, smooth(fd.from, fd.to, u)), smooth(0.95, 1.25, Math.abs(t)));
    return v;
  };
  const shaped = (nx) => ({
    point: gauss(nx, 0.016),
    round: 0.4 + 0.6 * gauss(nx, 0.035),
    square: 1 - smooth(0.03, 0.05, nx),
    wide: 0.75 + 0.3 * smooth(0, 0.05, nx),
    fork: 0.3 + 0.7 * gauss(nx - 0.018, 0.011),
  })[rec.shape] ?? 0.6 + 0.4 * gauss(nx, 0.03);
  const peak = Math.max(...Object.entries(zones).filter(([k]) => !["tache", "tacheGap", "jawSpan"].includes(k)).map(([, v]) => v), 0);
  const stubble = (u, t, x, y) => {
    const v = density(u, t, x, y);
    if (v <= 0.01) return 0;
    const here = L * v;
    return Math.min(1, v) * (here < 7 ? 0.26 + 0.065 * here : 0.8);
  };
  const parts = [];
  if (L * peak >= 7) {
    const rows = 120;
    const cols = 128;
    const U0 = 0.36;
    const T = 1.68;
    const W = cols + 1;
    const live = new Uint8Array((rows + 1) * W);
    const pts = [];
    const under = [];
    for (let i = 0; i <= rows; i++) {
      const u = lerp(U0, 1.22, i / rows);
      for (let j = 0; j <= cols; j++) {
        const t = lerp(-T, T, j / cols);
        const p = head.surface(u, t);
        const v = density(u, t, p[0], p[1]);
        const n = headNormal(head, u, t);
        const mmHere = L * v;
        under.push([p, u, t, smooth(3.5, 13, mmHere) * smooth(0.03, 0.4, v)]);
        let d = 0.001 * mmHere * (mmHere < 15 ? 0.62 : 0.5) * smooth(0.02, 0.32, v) + (v > 0.02 ? 0.0005 : 0);
        d *= 1 + 0.12 * noise3(p[0] * 300, p[1] * 300, p[2] * 300);
        let ext = 0.001 * Math.max(0, mmHere - 15) * 0.6 * smooth(0.84, 1.0, u) * shaped(Math.abs(p[0]) / s) * (1 - smooth(0.7, 1.3, Math.abs(t)));
        ext *= smooth(0.05, 0.4, v);
        // Areas trimmed to stubble (a beardstache's cheeks, a faded sideburn) sink under the skin and show as the stubble tint.
        d = lerp(-0.0016, d, smooth(0.008, 0.09, v) * smooth(3.5, 6.5, mmHere));
        pts.push([p[0] + n[0] * d, p[1] + n[1] * d - ext * 0.88, p[2] + n[2] * d + ext * 0.3]);
        live[i * W + j] = v > 0.008 && mmHere > 3 ? 1 : 0;
      }
    }
    const [cx, cy, cz] = head.center;
    const shell = gridGeometry(rows, cols, (i, j) => {
      const p = pts[i * W + j];
      return [p[0] + cx, p[1] + cy, p[2] + cz];
    }, { centerCol: cols / 2, inside: head.center, keep: (i, j) => live[i * W + j] || live[i * W + j + 1] || live[(i + 1) * W + j] || live[(i + 1) * W + j + 1] });
    // Shorter and thinner parts (a fade, the cheek line, the edges) take on the stubble-tinted skin under them.
    shell.userData.colorize = overSkin(under);
    parts.push(shell);
  }
  // Moustache ends: handlebar curls, Fu Manchu strands, or ends drawn out to points. Strands follow the face down to
  // the chin, then hang straight.
  const ends = {
    3: { pts: [[0.026, -0.054], [0.04, -0.057], [0.05, -0.052], [0.053, -0.043], [0.047, -0.038]], r: 0.0034, taper: 0.0026 },
    4: { pts: [[0.024, -0.058], [0.03, -0.066], [0.032, -0.08], [0.031, -0.098], [0.029, -0.118], [0.027, -0.14], [0.025, -0.158]], r: 0.0042, taper: 0.003 },
    5: { pts: [[0.02, -0.058], [0.032, -0.0596], [0.042, -0.059], [0.05, -0.057]], r: 0.0046, taper: 0.0038 },
  }[zones.tache];
  if (ends) {
    const [cx, cy, cz] = head.center;
    const lowest = -head.ryBot * 0.97;
    for (const sg of [1, -1]) {
      let zLast = 0;
      const pts = ends.pts.map(([x, y]) => {
        const X = sg * x * s;
        const Y = y * s;
        if (Y > lowest) zLast = head.frontZ(X, Y) + 0.004 * s;
        return [X + cx, Y + cy, zLast + cz];
      });
      parts.push(tubeGeometry(pts, (t) => (ends.r - ends.taper * t) * s, { radial: 8 }));
    }
  }
  return { build: parts.length ? (skinAt, hair) => colorParts(parts, skinAt, hair) : null, stubble, mm: L };
}
