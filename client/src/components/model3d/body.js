import * as THREE from "three";
import { FACE_SHAPES } from "@shared/grooming.js";
import { buildBmi } from "@/lib/bodySize";
import { clamp, curve, ellipsoid, gauss, gridGeometry, lerp, sec, ses, smooth, TAU } from "./geometry";

// Units are metres. Y is up, +Z is the direction the model faces, +X is the model's left.

const BUILDS = {
  slim: { sh: 0.95, ch: 0.9, wa: 0.88, hi: 0.93, limb: 0.88, bust: 0.88 },
  regular: { sh: 1, ch: 1, wa: 1, hi: 1, limb: 1, bust: 1 },
  athletic: { sh: 1.09, ch: 1.07, wa: 0.96, hi: 0.98, limb: 1.1, bust: 1 },
  broad: { sh: 1.1, ch: 1.14, wa: 1.2, hi: 1.1, limb: 1.13, bust: 1.12 },
  curvy: { sh: 1, ch: 1.03, wa: 1.03, hi: 1.15, limb: 1.07, bust: 1.2 },
  plus: { sh: 1.08, ch: 1.2, wa: 1.32, hi: 1.2, limb: 1.18, bust: 1.25 },
};

// [height fraction, half-width, front depth, back depth, superellipse n]
const TORSO_KEYS = {
  male: [
    [0.462, 0.152, 0.092, 0.1, 2.1],
    [0.5, 0.166, 0.098, 0.112, 2.1],
    [0.53, 0.17, 0.1, 0.114, 2.15],
    [0.57, 0.158, 0.096, 0.1, 2.2],
    [0.61, 0.147, 0.099, 0.09, 2.3],
    [0.655, 0.152, 0.106, 0.092, 2.35],
    [0.7, 0.164, 0.114, 0.1, 2.4],
    [0.745, 0.171, 0.108, 0.104, 2.55],
    [0.778, 0.182, 0.094, 0.098, 2.8],
    [0.8, 0.186, 0.076, 0.084, 3.1],
    [0.814, 0.158, 0.064, 0.07, 2.9],
    [0.826, 0.1, 0.056, 0.058, 2.4],
    [0.836, 0.064, 0.052, 0.054, 2.1],
  ],
  female: [
    [0.462, 0.156, 0.088, 0.108, 2.1],
    [0.5, 0.176, 0.092, 0.124, 2.1],
    [0.532, 0.18, 0.094, 0.124, 2.15],
    [0.575, 0.158, 0.088, 0.1, 2.2],
    [0.62, 0.124, 0.085, 0.08, 2.25],
    [0.66, 0.13, 0.09, 0.08, 2.3],
    [0.7, 0.146, 0.095, 0.085, 2.35],
    [0.745, 0.15, 0.092, 0.086, 2.5],
    [0.778, 0.16, 0.084, 0.085, 2.7],
    [0.8, 0.164, 0.068, 0.07, 3],
    [0.814, 0.138, 0.056, 0.06, 2.8],
    [0.826, 0.086, 0.05, 0.052, 2.3],
    [0.836, 0.054, 0.046, 0.048, 2.1],
  ],
};

function buildFactor(b) {
  return curve([
    [0.47, { w: b.hi, d: b.hi }],
    [0.535, { w: b.hi, d: b.hi * 0.98 }],
    [0.615, { w: b.wa, d: b.wa }],
    [0.7, { w: b.ch, d: b.ch }],
    [0.79, { w: b.sh, d: (b.ch + 1) / 2 }],
    [0.83, { w: 1, d: 1 }],
  ]);
}

/**
 * Body measurements and surface functions. Garments are built by offsetting these same surfaces,
 * which is why they sit on the body like real clothes instead of being painted on.
 */
export function makeBody(profile = {}) {
  const gender = profile.gender === "female" ? "female" : "male";
  const female = gender === "female";
  const av = profile.avatar || {};
  const buildId = BUILDS[av.build] ? av.build : BUILDS[profile.bodyType] ? profile.bodyType : "regular";
  const baseH = female ? 1.64 : 1.76;
  const H = av.heightCm ? clamp(av.heightCm / 100, 1.3, 2.2) : baseH * ({ short: 0.95, tall: 1.05 }[av.height] || 1);
  const s = H / baseH;
  // People don't get proportionally wider as they get taller, so a tall model looks longer and a short one stockier.
  const ws = s ** 0.55;
  // Weight above or below what the build usually weighs is body fat: belly, waist, hips, limbs and chest.
  const bmi = av.weightKg ? av.weightKg / H ** 2 : 0;
  const fat = bmi ? clamp((bmi - buildBmi(buildId, gender)) / 9, -0.45, 1.8) : 0;
  const b0 = BUILDS[buildId];
  const b = {
    sh: b0.sh * (1 + 0.03 * fat), ch: b0.ch * (1 + 0.1 * fat), wa: b0.wa * (1 + 0.24 * fat), hi: b0.hi * (1 + 0.13 * fat),
    limb: b0.limb * (1 + 0.24 * fat), bust: b0.bust * (1 + 0.3 * fat),
  };
  const keys = TORSO_KEYS[gender].map(([h, hw, df, db, n]) => [h, { hw: hw * ws, df: df * ws, db: db * ws, n }]);
  const tk = curve(keys);
  const bf = buildFactor(b);
  const bustAmp = (female ? 0.046 : 0.01) * b.bust * ws;
  const gluteAmp = (female ? 0.03 : 0.016) * b.hi * ws;
  const bellyAmp = 0.034 * ws * Math.max(0, fat + (buildId === "plus" ? 0.45 : buildId === "broad" ? 0.15 : 0));
  const belly = (h, x) => (bellyAmp ? bellyAmp * gauss(h - 0.585, 0.048) * gauss(x, 0.1 * ws) : 0);

  const crotchY = 0.462 * H;
  const shoulderY = 0.8 * H;
  const neckBaseY = 0.836 * H;
  const waistY = (female ? 0.62 : 0.61) * H;
  const hipY = 0.53 * H;
  const chestY = 0.705 * H;
  const kneeY = 0.285 * H;
  const ankleY = 0.05 * H;

  const torsoKeys = (y) => {
    const h = y / H;
    const k = tk(h);
    const f = bf(h);
    return { hw: k.hw * f.w, df: k.df * f.d, db: k.db * f.d, n: k.n };
  };

  /** Point on the torso surface at height y and angle t (0 = front centre), pushed out by e. */
  const torso = (y, t, e = 0, { garment = false } = {}) => {
    const k = torsoKeys(y);
    const x = (k.hw + e) * ses(t, k.n);
    const front = Math.cos(t) > 0;
    let z = (front ? k.df + e : k.db + e) * sec(t, k.n);
    const h = y / H;
    if (front) {
      const xb = 0.072 * s * (female ? 1 : 1.15);
      const ax = garment ? Math.max(Math.abs(x), xb) : Math.abs(x);
      z += bustAmp * gauss(h - (female ? 0.712 : 0.72), female ? 0.022 : 0.03) * gauss(ax - xb, female ? 0.042 * s : 0.06 * s) * (garment ? 1.04 : 1);
      z += belly(h, x);
    } else {
      z -= gluteAmp * gauss(h - 0.505, 0.03) * gauss(Math.abs(x) - 0.068 * s, 0.06 * s);
      z -= 0.006 * s * gauss(h - 0.745, 0.03) * gauss(Math.abs(x) - 0.07 * s, 0.04 * s);
    }
    return [x, y, z];
  };

  // Legs: from inside the hip, through the knee, ending inside the foot. Radius is keyed by height.
  const legX = 0.086 * ws * Math.sqrt(b.hi);
  const legPath = [
    [legX * 0.96, 0.565 * H, -0.004 * s],
    [legX, 0.47 * H, 0.002 * s],
    [legX * 1.04, 0.37 * H, 0.006 * s],
    [legX * 1.07, kneeY, 0.01 * s],
    [legX * 1.1, 0.16 * H, -0.004 * s],
    [legX * 1.12, 0.03 * H, -0.01 * s],
  ];
  const legRH = curve([
    [0.565, 0.06],
    [0.53, 0.088],
    [0.5, 0.093],
    [0.42, 0.083],
    [0.34, 0.069],
    [0.305, 0.057],
    [0.285, 0.053],
    [0.255, 0.051],
    [0.2, 0.057],
    [0.13, 0.043],
    [0.075, 0.033],
    [0.03, 0.031],
  ]);
  const limbS = ws * Math.sqrt(b.limb) * (female ? 0.94 : 1);
  const legR = (t) => {
    const h = sampleLine(legPath, t)[1] / H;
    return legRH(h) * limbS * lerp(1, b.hi, smooth(0.38, 0.5, h));
  };

  const legPoint = (side, t, a, e = 0) => {
    const P = sampleLine(legPath, t);
    const h = P[1] / H;
    const r = legR(t) + e;
    const back = Math.cos(a) < 0;
    const bulge = back ? 0.013 * limbS * gauss(h - 0.205, 0.035) : 0.004 * limbS * gauss(h - 0.4, 0.05) + 0.003 * limbS * gauss(h - 0.29, 0.012);
    return [P[0] * side + r * Math.sin(a), P[1], P[2] + (r + bulge) * Math.cos(a)];
  };

  // Arms in a relaxed A-pose; the hand's palm faces the thigh.
  const shX = keys[9][1].hw * bf(0.8).w - 0.01 * s;
  const upper = 0.186 * H;
  const fore = 0.15 * H;
  const a1 = (10 * Math.PI) / 180;
  const a2 = (13 * Math.PI) / 180;
  const elbow = [shX + Math.sin(a1) * upper, shoulderY - 0.012 * s - Math.cos(a1) * upper, -0.018 * s];
  const wrist = [elbow[0] + Math.sin(a2) * fore, elbow[1] - Math.cos(a2) * fore, 0.012 * s];
  const armPath = [[shX, shoulderY - 0.012 * s, -0.004 * s], [lerp(shX, elbow[0], 0.5), lerp(shoulderY, elbow[1], 0.5), -0.012 * s], elbow, [lerp(elbow[0], wrist[0], 0.5), lerp(elbow[1], wrist[1], 0.5), 0], wrist];
  const armR = curve([
    [0, 0.054],
    [0.08, 0.052],
    [0.22, 0.044],
    [0.4, 0.04],
    [0.5, 0.036],
    [0.56, 0.035],
    [0.66, 0.039],
    [0.84, 0.03],
    [1, 0.025],
  ]);
  const armS = limbS * (female ? 0.86 : 1) * (b.limb > 1.05 ? 1.04 : 1);
  const armFrame = (t) => frameOnLine(armPath, t);
  /** t < 0 rounds the top of the arm into a shoulder cap (t = ARM_CAP is the pole). */
  const armPoint = (side, t, a, e = 0) => {
    if (t < 0) {
      const { p, tan, side: sv, fwd } = armFrame(0);
      const q = Math.min(1, t / ARM_CAP);
      const r0 = armR(0) * armS + e;
      const r = r0 * Math.cos((q * Math.PI) / 2);
      const back = r0 * 0.5 * Math.sin((q * Math.PI) / 2);
      const ox = r * Math.sin(a);
      const oz = r * Math.cos(a);
      return [(p[0] - tan[0] * back + sv[0] * ox + fwd[0] * oz) * side, p[1] - tan[1] * back + sv[1] * ox + fwd[1] * oz, p[2] - tan[2] * back + sv[2] * ox + fwd[2] * oz];
    }
    const { p, side: sv, fwd } = armFrame(t);
    const r = armR(t) * armS + e;
    const flat = t > 0.6 ? lerp(1, 0.82, smooth(0.6, 1, t)) : 1;
    const bic = Math.cos(a) > 0 && t > 0.15 && t < 0.45 ? 0.004 * armS * gauss(t - 0.3, 0.08) : 0;
    const ox = r * Math.sin(a);
    const oz = (r + bic) * Math.cos(a) * flat;
    return [(p[0] + sv[0] * ox + fwd[0] * oz) * side, p[1] + sv[1] * ox + fwd[1] * oz, p[2] + sv[2] * ox + fwd[2] * oz];
  };

  const face = FACE_SHAPES[profile.grooming?.faceShape] ? profile.grooming.faceShape : "oval";
  const head = makeHead({ s: s ** 0.75 * (female ? 0.94 : 1), H, face, female });
  const neck = { r: (female ? 0.05 : 0.058) * ws * (1 + 0.08 * Math.max(0, fat)), y0: 0.8 * H, y1: head.center[1] - 0.05 * head.s };

  /** Moves a point out of the head, neck and torso, keeping `gap` of clearance (used to drape hair and scarves). `clothes` adds room over the torso. */
  const pushOut = (p, gap = 0.01, clothes = 0) => {
    let [x, y, z] = p;
    const hc = head.center;
    const dx = x - hc[0];
    const dy = y - hc[1];
    const dz = z - hc[2];
    const ry = (dy > 0 ? head.ryTop : head.ryBot) + gap;
    const rz = (dz > 0 ? head.rzF : head.rzB) + gap;
    const q = (dx / (head.rx + gap)) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2;
    if (q < 1) {
      const k = 1 / Math.sqrt(q);
      x = hc[0] + dx * k;
      y = hc[1] + dy * k;
      z = hc[2] + dz * k;
    }
    if (y > neckBaseY - 0.01 && y < neck.y1 + 0.02) {
      const zc = lerp(-0.006 * s, hc[2] - 0.026 * s, clamp((y - neck.y0) / (neck.y1 - neck.y0)));
      const r = Math.hypot(x, z - zc);
      const R = neck.r * 1.1 + gap + clothes * 1.4 * (1 - smooth(neckBaseY - 0.005, neckBaseY + 0.05, y));
      if (r < R) {
        const k = R / (r || 1e-6);
        x *= k;
        z = zc + (z - zc) * k;
      }
    }
    if (y <= neckBaseY && y > crotchY) {
      const k = torsoKeys(y);
      const h = y / H;
      const bust = z > 0 ? bustAmp * gauss(h - (female ? 0.712 : 0.72), female ? 0.03 : 0.03) * gauss(Math.abs(x) - 0.072 * s, 0.06 * s) + belly(h, x) : 0;
      const g2 = gap + clothes;
      const d = (z >= 0 ? k.df + bust : k.db) + g2;
      const qq = Math.abs(x / (k.hw + g2)) ** k.n + Math.abs(z / d) ** k.n;
      if (qq < 1) {
        const l = qq ** (-1 / k.n);
        x *= l;
        z *= l;
      }
    }
    return [x, y, z];
  };

  return {
    gender, female, H, s, build: b,
    y: { crotch: crotchY, shoulder: shoulderY, neckBase: neckBaseY, waist: waistY, hip: hipY, chest: chestY, knee: kneeY, ankle: ankleY },
    torso, torsoKeys, legPoint, legPath, armPoint, armPath, armFrame, armR: (t) => armR(Math.max(0, t)) * armS, legR,
    head,
    neck,
    pushOut,
    footLen: (female ? 0.235 : 0.262) * s,
    legX,
  };
}

export const ARM_CAP = -0.1;

// ─── Lines and frames ─────────────────────────────────────────────────────────

function sampleLine(pts, t) {
  const n = pts.length - 1;
  const f = clamp(t) * n;
  const i = Math.min(n - 1, Math.floor(f));
  const u = f - i;
  const a = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const d = pts[Math.min(n, i + 2)];
  return [0, 1, 2].map((k) => catmull(a[k], p1[k], p2[k], d[k], u));
}
const catmull = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);

/** Position + orthonormal frame at t along a polyline; `fwd` is kept close to +Z so limbs don't twist. */
export function frameOnLine(pts, t) {
  const p = sampleLine(pts, t);
  const q = sampleLine(pts, Math.min(1, t + 0.01));
  const o = sampleLine(pts, Math.max(0, t - 0.01));
  const T = new THREE.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
  const F = new THREE.Vector3(0, 0, 1).addScaledVector(T, -T.z).normalize();
  const S = new THREE.Vector3().crossVectors(T, F).normalize().negate();
  return { p, tan: T.toArray(), side: S.toArray(), fwd: F.toArray() };
}
export { sampleLine };

// ─── Head ─────────────────────────────────────────────────────────────────────

function makeHead({ s, H, face, female }) {
  const fs = FACE_SHAPES[face].head;
  const rx = (female ? 0.074 : 0.078) * s;
  const ryTop = 0.118 * s;
  const ryBot = 0.112 * s * (fs.length / 1.36) ** 0.85;
  const rzF = 0.097 * s;
  const rzB = 0.104 * s;
  const center = [0, H - ryTop, 0.016 * s];
  const jc = fs.jawCorner;
  // The lower half's profiles start level (the keys above 0 only set the slope there), so they meet the dome
  // above without a crease at ear height.
  const W = curve([
    [0.25, 1],
    [0, 1],
    [-0.25, 0.99],
    [-0.5, lerp(0.99, fs.jaw, 0.55)],
    [-0.72, fs.jaw * (0.95 + 0.05 * jc)],
    [-0.86, lerp(fs.jaw, fs.chin, 0.5 - 0.22 * jc)],
    [-0.96, fs.chin],
    [-1, fs.chin * 0.82],
  ]);
  const DF = curve([[0.25, 1], [0, 1], [-0.4, 0.97], [-0.7, 0.9], [-0.9, 0.84], [-1, 0.78]]);
  const DB = curve([[0.25, 1], [0, 1], [-0.25, 0.88], [-0.5, 0.62], [-0.75, 0.5], [-1, 0.44]]);
  const fh = fs.forehead / 0.9;

  /** Point on the bare head surface. s∈[0,1.22] runs crown → chin → under the jaw; t is the angle (0 = front). */
  const surface = (u, t, { features = true } = {}) => {
    let x;
    let y;
    let z;
    // Front and back depths blend across the sides; switching at exactly 90° leaves a crease glossy hair shows up.
    const fb = smooth(-0.3, 0.3, Math.cos(t));
    if (u <= 0.5) {
      const a = Math.PI * u;
      y = Math.cos(a) * ryTop;
      const yr = y / ryTop;
      const sa = Math.sin(a);
      const w = rx * sa * lerp(1, fh, smooth(0.05, 0.55, yr) * (1 - smooth(0.75, 1, yr)));
      const n = 2.1 + 0.1 * smooth(0, 0.6, yr);
      const d = lerp(rzB * Math.sin(a) ** 0.9 * (1 + 0.04 * gauss(yr - 0.25, 0.3) * smooth(0, 0.2, yr)), rzF * sa ** 0.85, fb);
      x = w * ses(t, n);
      z = d * sec(t, n);
    } else if (u <= 1) {
      const v = (u - 0.5) * 2;
      const yr = -Math.sin((v * Math.PI) / 2);
      y = yr * ryBot;
      const n = 2.1 + jc * 1.5 * gauss(yr + 0.74, 0.13);
      const w = rx * W(yr);
      const d = lerp(rzB * DB(yr), rzF * DF(yr), fb);
      x = w * ses(t, n);
      z = d * sec(t, n);
    } else {
      const k = smooth(1, 1.22, u);
      const yr = -1;
      const n = 2.1 + jc * 1.5 * gauss(yr + 0.74, 0.13);
      const w = rx * W(yr);
      const d = lerp(rzB * DB(yr), rzF * DF(yr), fb);
      const x0 = w * ses(t, n);
      const z0 = d * sec(t, n);
      const nr = 0.046 * s;
      const x1 = nr * Math.sin(t);
      const z1 = -0.012 * s + nr * Math.cos(t);
      x = lerp(x0, x1, k);
      z = lerp(z0, z1, k);
      y = lerp(-ryBot, -ryBot * 0.55, k ** 0.8) - 0.012 * s * Math.sin(k * Math.PI) * (Math.cos(t) > 0 ? 1 : 0);
    }
    if (features && Math.cos(t) > 0.05) z += featureZ(x, y, s, female) * smooth(0.05, 0.4, Math.cos(t));
    return [x, y, z];
  };

  /** z of the face surface at (x, y) — used to seat eyes, brows and glasses. */
  const frontZ = (x, y) => {
    const yr = y / (y >= 0 ? ryTop : ryBot);
    const u = y >= 0 ? Math.acos(clamp(yr, -1, 1)) / Math.PI : 0.5 + (Math.asin(clamp(-yr, 0, 1)) / (Math.PI / 2)) * 0.5;
    const ax = Math.abs(x);
    let lo = 0;
    let hi = Math.PI / 2;
    for (let i = 0; i < 24; i++) {
      const m = (lo + hi) / 2;
      if (surface(u, m, { features: false })[0] < ax) lo = m;
      else hi = m;
    }
    return surface(u, Math.sign(x) * (lo + hi) / 2)[2];
  };

  /** Outward surface normal (numerical). */
  const normal = (u, t) => {
    const e = 0.002;
    const p = surface(u, t);
    const a = surface(Math.min(1.22, u + e), t);
    const b = surface(u, t + e);
    const du = new THREE.Vector3(a[0] - p[0], a[1] - p[1], a[2] - p[2]);
    const dt = new THREE.Vector3(b[0] - p[0], b[1] - p[1], b[2] - p[2]);
    const n = new THREE.Vector3().crossVectors(dt, du).normalize();
    if (n.x * p[0] + n.y * p[1] + n.z * p[2] < 0) n.negate();
    return n;
  };

  return {
    rx, ryTop, ryBot, rzF, rzB, center, surface, frontZ, normal, s, face,
    eyeY: 0.0,
    browY: 0.024 * s,
    noseY: -0.045 * s * (ryBot / (0.112 * s)),
    mouthY: -0.068 * s * (ryBot / (0.112 * s)),
    chinY: -ryBot,
    hairlineY: 0.08 * s,
  };
}

const lens = (x, w) => Math.sqrt(Math.max(0, 1 - (x / w) ** 2));

/** Brow ridge, eye sockets, nose, cheekbones, lips and chin as small displacements of the face. */
function featureZ(x, y, s, female) {
  const ax = Math.abs(x);
  const k = female ? 0.85 : 1;
  let dz = 0;
  dz += 0.0048 * s * k * gauss(y - 0.024 * s, 0.009 * s) * gauss(x, 0.042 * s);
  dz -= 0.0085 * s * gauss(ax - 0.033 * s, 0.0125 * s) * gauss(y - 0.003 * s, 0.0105 * s);
  // The skin behind the eye opening drops out of the way so the lids, not the skin, shape the opening.
  dz -= 0.0065 * s * gauss(ax - 0.034 * s, 0.0105 * s) * gauss(y - 0.002 * s, 0.0062 * s);
  const ny = y / s;
  const nh = ny > 0.02 ? 0 : ny > 0.008 ? lerp(0, 0.0055, (0.02 - ny) / 0.012) : ny > -0.036 ? lerp(0.0055, 0.022, (0.008 - ny) / 0.044) : ny > -0.046 ? lerp(0.022, 0.009, (-0.036 - ny) / 0.01) : ny > -0.053 ? lerp(0.009, 0, (-0.046 - ny) / 0.007) : 0;
  const nw = (ny > -0.02 ? 0.0055 : lerp(0.0055, 0.0095, clamp((-0.02 - ny) / 0.02))) * s * (female ? 0.9 : 1);
  dz += nh * s * k * gauss(x, nw);
  dz += 0.0068 * s * gauss(ax - 0.0145 * s, 0.0052 * s) * gauss(y + 0.041 * s, 0.0055 * s);
  dz += 0.0042 * s * gauss(ax - 0.042 * s, 0.017 * s) * gauss(y + 0.026 * s, 0.017 * s);
  const L1 = lens(x, 0.025 * s);
  const L2 = lens(x, 0.022 * s);
  const bow = 0.0012 * s * gauss(ax - 0.006 * s, 0.004 * s);
  dz += 0.0052 * s * L1 ** 0.6 * gauss(y + 0.062 * s - bow, 0.0038 * s * (0.4 + 0.6 * L1));
  dz += 0.0058 * s * L2 ** 0.6 * gauss(y + 0.0735 * s, 0.0046 * s * (0.4 + 0.6 * L2));
  dz -= 0.0022 * s * lens(x, 0.027 * s) ** 0.5 * gauss(y + 0.0675 * s, 0.0014 * s);
  dz -= 0.0015 * s * gauss(y + 0.083 * s, 0.004 * s) * gauss(x, 0.012 * s);
  dz += 0.0045 * s * gauss(y + 0.1 * s, 0.012 * s) * gauss(x, 0.02 * s);
  dz += 0.0012 * s * gauss(y + 0.053 * s, 0.004 * s) * (gauss(ax - 0.004 * s, 0.002 * s));
  return dz;
}

/** Lip / blush / stubble / scalp colour for a head vertex (linear RGB). */
export function headTint(x, y, z, u, t, head, { lip, skin, female, stubble, stubbleColor, scalp, hairColor }) {
  const s = head.s;
  let c = skin;
  const ax = Math.abs(x);
  const front = z > 0.03 * s;
  if (front) {
    const L1 = lens(x, 0.024 * s);
    const L2 = lens(x, 0.021 * s);
    const bow = 0.0012 * s * gauss(ax - 0.006 * s, 0.004 * s);
    const lipM = Math.max(
      smooth(0, 0.3, L1) * gauss(y + 0.0615 * s - bow, 0.0034 * s * (0.35 + 0.65 * L1)),
      smooth(0, 0.3, L2) * gauss(y + 0.0738 * s, 0.0044 * s * (0.35 + 0.65 * L2)),
    );
    if (lipM > 0.02) c = mixRgb(c, lip, Math.min(1, lipM * 1.25));
    const blush = gauss(ax - 0.042 * s, 0.016 * s) * gauss(y + 0.03 * s, 0.014 * s) * (female ? 0.22 : 0.08);
    if (blush > 0.01) c = mixRgb(c, [0.86, 0.42, 0.42], blush);
    const under = gauss(ax - 0.033 * s, 0.01 * s) * gauss(y + 0.012 * s, 0.004 * s) * 0.12;
    if (under > 0.01) c = mixRgb(c, [c[0] * 0.7, c[1] * 0.62, c[2] * 0.66], under);
  }
  // Colours are linear, where a 50% mix towards dark hair only looks ~20% darker; the curves make short hair read as hair.
  if (stubble) {
    const m = stubble(u, t, x, y, z);
    if (m > 0.01) c = mixRgb(c, stubbleColor, 1 - (1 - Math.min(1, m)) ** 1.7);
  }
  if (scalp) {
    const m = scalp(x, y, z);
    if (m > 0.01) c = mixRgb(c, hairColor || stubbleColor, 1 - (1 - Math.min(1, m)) ** 2.2);
  }
  return c;
}
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ─── Skin meshes ──────────────────────────────────────────────────────────────

const ROWS = { torso: 72, limb: 44, head: 120 };
const COLS = { torso: 72, limb: 28, head: 132 };

export function torsoGeometry(body, { y0 = body.y.crotch - 0.01, y1 = body.y.neckBase + 0.004, e = 0 } = {}) {
  return gridGeometry(ROWS.torso, COLS.torso, (i, j) => body.torso(lerp(y0, y1, i / ROWS.torso), (j / COLS.torso) * TAU - Math.PI, e), { centerCol: COLS.torso / 2 });
}

export function legGeometry(body, side, { t0 = 0, t1 = 1, e = 0 } = {}) {
  return gridGeometry(ROWS.limb, COLS.limb, (i, j) => body.legPoint(side, lerp(t0, t1, i / ROWS.limb), (j / COLS.limb) * TAU - Math.PI, e), { centerCol: COLS.limb / 2 });
}

/** Arm (or sleeve) tube; t0 < 0 adds the rounded shoulder cap. */
export function armGeometry(body, side, { t0 = ARM_CAP, t1 = 1, e = 0 } = {}) {
  const capRows = t0 < 0 ? 8 : 0;
  const rows = ROWS.limb + capRows;
  return gridGeometry(rows, COLS.limb, (i, j) => {
    const t = i < capRows ? lerp(t0, 0, i / capRows) : lerp(Math.max(0, t0), t1, (i - capRows) / ROWS.limb);
    return body.armPoint(side, t, (j / COLS.limb) * TAU - Math.PI, e);
  }, { centerCol: COLS.limb / 2 });
}

export function neckGeometry(body) {
  const { r, y0, y1 } = body.neck;
  const hc = body.head.center;
  return gridGeometry(16, 28, (i, j) => {
    const t = i / 16;
    const a = (j / 28) * TAU - Math.PI;
    const y = lerp(y0, y1, t);
    const rr = r * (1 + 0.12 * (1 - smooth(0, 0.35, t)) + 0.05 * gauss(t - 0.85, 0.12));
    const zc = lerp(-0.006 * body.s, hc[2] - 0.026 * body.s, t);
    return [rr * Math.sin(a), y, zc + rr * 1.08 * Math.cos(a) + (Math.cos(a) > 0 ? 0.004 * body.s * gauss(t - 0.55, 0.12) : 0)];
  }, { centerCol: 14 });
}

/** Bare head with sculpted face; vertex colours carry lips, blush and stubble shading. */
export function headGeometry(body, tint) {
  const hd = body.head;
  const [cx, cy, cz] = hd.center;
  const rows = ROWS.head;
  const cols = COLS.head;
  const geo = gridGeometry(rows, cols, (i, j) => {
    const u = (i / rows) * 1.22;
    const p = hd.surface(u, (j / cols) * TAU - Math.PI);
    return [p[0] + cx, p[1] + cy, p[2] + cz];
  }, { centerCol: cols / 2 });
  if (tint) {
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) {
        const k = i * (cols + 1) + j;
        const c = tint(pos.getX(k) - cx, pos.getY(k) - cy, pos.getZ(k) - cz, (i / rows) * 1.22, (j / cols) * TAU - Math.PI);
        col[k * 3] = c[0];
        col[k * 3 + 1] = c[1];
        col[k * 3 + 2] = c[2];
      }
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  }
  return geo;
}

export function earGeometry(body, side) {
  const hd = body.head;
  const [cx, cy, cz] = hd.center;
  const s = hd.s;
  const outer = ellipsoid(0.011 * s, 0.03 * s, 0.021 * s, [0, 0, 0], { w: 16, h: 12 });
  const p = outer.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const inner = x > 0 ? 1 : 0;
    const cup = inner * 0.007 * s * gauss(y / s, 0.012) * gauss(z / s, 0.009);
    p.setX(i, x - cup);
    if (y < -0.012 * s) p.setZ(i, z * 0.8);
  }
  outer.computeVertexNormals();
  outer.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.08, -0.35, 0.12)));
  if (side < 0) outer.scale(-1, 1, 1);
  outer.translate(side * hd.rx * 0.96 + cx, cy - 0.012 * s, cz - 0.014 * s);
  if (side < 0) {
    const idx = outer.index.array;
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  }
  return outer;
}

export function handGeometry(body, side) {
  const { p, tan, side: sv, fwd } = body.armFrame(1);
  const s = body.s * (body.female ? 0.9 : 1);
  const len = 0.185 * s;
  const prof = curve([[0, { w: 0.03, t: 0.02 }], [0.15, { w: 0.04, t: 0.017 }], [0.45, { w: 0.044, t: 0.015 }], [0.6, { w: 0.042, t: 0.013 }], [0.88, { w: 0.034, t: 0.01 }], [1, { w: 0.012, t: 0.006 }]]);
  const rows = 22;
  const cols = 20;
  const curl = (t) => 0.035 * s * smooth(0.5, 1, t) ** 2;
  const hand = gridGeometry(rows, cols, (i, j) => {
    const t = i / rows;
    const a = (j / cols) * TAU - Math.PI;
    const pr = prof(t);
    const d = t * len;
    const ox = pr.t * s * Math.sin(a) - curl(t);
    const oz = pr.w * s * Math.cos(a) + 0.008 * s * t;
    const x = p[0] + tan[0] * d + sv[0] * ox + fwd[0] * oz;
    const y = p[1] + tan[1] * d + sv[1] * ox + fwd[1] * oz;
    const z = p[2] + tan[2] * d + sv[2] * ox + fwd[2] * oz;
    return [x * side, y, z];
  }, { centerCol: cols / 2 });
  return hand;
}

export function thumbGeometry(body, side) {
  const { p, tan, side: sv, fwd } = body.armFrame(1);
  const s = body.s * (body.female ? 0.9 : 1);
  const pt = (d, ox, oz) => [(p[0] + tan[0] * d + sv[0] * ox + fwd[0] * oz) * side, p[1] + tan[1] * d + sv[1] * ox + fwd[1] * oz, p[2] + tan[2] * d + sv[2] * ox + fwd[2] * oz];
  const path = [pt(0.03 * s, -0.006 * s, 0.03 * s), pt(0.06 * s, -0.012 * s, 0.045 * s), pt(0.09 * s, -0.018 * s, 0.05 * s), pt(0.11 * s, -0.022 * s, 0.048 * s)];
  return { path, r: (t) => (0.0105 - 0.003 * t) * s };
}

// ─── Feet ─────────────────────────────────────────────────────────────────────

const FOOT = curve([[0, { w: 0.03, h: 0.05 }], [0.12, { w: 0.036, h: 0.07 }], [0.35, { w: 0.038, h: 0.072 }], [0.62, { w: 0.044, h: 0.05 }], [0.8, { w: 0.043, h: 0.034 }], [0.95, { w: 0.032, h: 0.024 }], [1, { w: 0.012, h: 0.012 }]]);
export const FOOT_BALL = 0.72;

/** Pointing the foot for a heel of `heel` metres: rotation about the ankle and how much the body rises. */
export function footPose(body, heel = 0) {
  const s = body.s;
  const zh = -0.06 * s;
  const zb = zh + FOOT_BALL * body.footLen;
  const pivot = [0.07 * s, -0.01 * s];
  if (!heel) return { theta: 0, lift: 0, pivot, zb };
  const theta = Math.asin(clamp(heel / (zb - zh), 0, 0.8));
  const lift = -pivot[0] * (1 - Math.cos(theta)) + (zb - pivot[1]) * Math.sin(theta);
  return { theta, lift, pivot, zb, heel };
}

const rotYZ = (y, z, py, pz, th) => {
  const dy = y - py;
  const dz = z - pz;
  return [py + dy * Math.cos(th) - dz * Math.sin(th), pz + dz * Math.cos(th) + dy * Math.sin(th)];
};

const TOE_CAP = 0.07;
const HEEL_CAP = 0.06;

/** Row spacing for a full heel-to-toe surface: denser at both ends so the rounded caps stay smooth. */
export const footRow = (f) => f - (0.62 * Math.sin(TAU * f)) / TAU;

/**
 * Foot surface point: t runs heel → toe, a around the foot (0 = top). Shoes reuse it with an offset `e`.
 * The cross-section shrinks to a point at both ends, so neither the toe nor the heel is an open ring.
 */
export function footPoint(body, side, t, a, e = 0, pose) {
  const s = body.s;
  const pr = FOOT(t);
  const w = pr.w * s + e;
  const h = pr.h * s + e;
  const qt = clamp((t - 1 + TOE_CAP) / TOE_CAP, 0, 1);
  const qh = clamp((HEEL_CAP - t) / HEEL_CAP, 0, 1);
  // The toe rounds off in both directions; the heel only narrows, so its back stays upright.
  const k = Math.sqrt(Math.max(0, 1 - Math.max(qt, qh) ** 2));
  const ky = Math.sqrt(Math.max(0, 1 - qt * qt));
  let z = -0.06 * s + t * body.footLen + e * 0.6 * qt - e * 0.5 * qh;
  const c = Math.cos(a);
  const yc = h * 0.4;
  let y = (c > 0 ? h * c ** 0.8 : h * 0.12 * c) + h * 0.12;
  if (c <= 0) y -= e * 0.5;
  y = yc + (y - yc) * ky;
  const x = (body.legX * 1.12 + 0.012 * s * t + w * k * ses(a, 2.4)) * side - (t > 0.7 ? 0.006 * s * side * (t - 0.7) : 0);
  if (pose?.theta) {
    [y, z] = rotYZ(y, z, pose.pivot[0], pose.pivot[1], pose.theta);
    const k = smooth(FOOT_BALL - 0.05, FOOT_BALL + 0.08, t);
    if (k > 0) {
      const [by, bz] = rotYZ(0, pose.zb, pose.pivot[0], pose.pivot[1], pose.theta);
      [y, z] = rotYZ(y, z, by, bz, -pose.theta * k);
    }
    y += pose.lift;
  }
  return [x, Math.max(0.0015, y), z];
}

export function footGeometry(body, side, { e = 0, pose, t0 = 0, t1 = 1 } = {}) {
  const rows = 36;
  const cols = 24;
  const tAt = (f) => lerp(t0, t1, t0 === 0 && t1 === 1 ? footRow(f) : f);
  return gridGeometry(rows, cols, (i, j) => footPoint(body, side, tAt(i / rows), (j / cols) * TAU - Math.PI, e, pose), { centerCol: cols / 2 });
}
