import * as THREE from "three";
import { colorHex } from "@shared/colors.js";
import { clamp, cylinder, ellipsoid, gridGeometry, lerp, mergeAll, roundedBox, smooth, TAU, tubeGeometry } from "./geometry";
import { hangPoint, tAtX } from "./garments";
import { METAL_HEX } from "./textures";

// Watches, belts, eyewear, caps, bags, scarves, ties and jewellery. Each returns [{ geo, mat }] where
// mat is either a role name or a { kind, color } description resolved by avatar.js.

const M = (kind, color, extra) => ({ kind, color, ...extra });

/** Left wrist, dial turned towards the viewer a little so it reads from the front. */
export function buildWatch(body, item, { over = 0, dialPhoto = null } = {}) {
  const sub = item.category?.sub || "dress watch";
  const w = item.watch || {};
  const s = body.s * (body.female ? 0.92 : 1);
  const metalName = w.metal || "silver";
  const metalHex = METAL_HEX[metalName] || colorHex(metalName);
  const strapKind = w.strap || (sub === "smartwatch" ? "silicone" : sub === "digital watch" ? "rubber" : "leather");
  const strapHex = strapKind === "metal" ? metalHex : w.strapHex || colorHex(w.strapColor || item.color?.[1] || (strapKind === "leather" ? "brown" : "black"));
  const side = 1;
  const T = 0.93;
  const { p, tan, side: sv, fwd } = body.armFrame(T);
  const P = [p[0] * side, p[1], p[2]];
  const SV = new THREE.Vector3(sv[0] * side, sv[1], sv[2]);
  const FW = new THREE.Vector3(fwd[0] * side, fwd[1], fwd[2]);
  const TN = new THREE.Vector3(tan[0] * side, tan[1], tan[2]);
  const r = body.armR(T) + 0.003 + over;
  const width = (sub === "dress watch" ? 0.017 : sub === "smartwatch" ? 0.022 : 0.02) * s;
  const parts = [];
  const band = gridGeometry(4, 36, (i, j) => {
    const a = (j / 36) * TAU;
    const d = lerp(-width / 2, width / 2, i / 4);
    const rr = r * (1 + 0.04 * Math.sin((Math.PI * i) / 4));
    const flat = 0.82;
    const o = SV.clone().multiplyScalar(Math.cos(a) * rr).add(FW.clone().multiplyScalar(Math.sin(a) * rr * flat));
    return [P[0] + o.x + TN.x * d, P[1] + o.y + TN.y * d, P[2] + o.z + TN.z * d];
  }, { centerCol: 18, inside: P });
  const strapMat = strapKind === "metal" ? M("metal", strapHex, { links: true }) : strapKind === "leather" ? M("leather", strapHex) : strapKind === "fabric" ? M("fabric", strapHex) : M("rubber", strapHex);
  parts.push({ geo: band, mat: strapMat });

  const face = SV.clone().multiplyScalar(0.8).add(FW.clone().multiplyScalar(0.6)).normalize();
  const C = new THREE.Vector3(...P).addScaledVector(face, r * 0.98);
  const basis = new THREE.Matrix4().makeBasis(TN.clone().cross(face).normalize(), TN.clone(), face).setPosition(C);
  const square = sub === "smartwatch" || sub === "digital watch";
  const R = (sub === "dress watch" ? 0.017 : sub === "diver watch" ? 0.021 : sub === "field watch" ? 0.019 : 0.02) * s;
  const H = (sub === "dress watch" ? 0.007 : sub === "diver watch" ? 0.012 : 0.01) * s;
  let caseGeo;
  if (square) {
    const wv = (sub === "smartwatch" ? 0.034 : 0.036) * s;
    const hv = (sub === "smartwatch" ? 0.041 : 0.032) * s;
    caseGeo = roundedBox(wv, hv, H, Math.min(wv, hv) * 0.22, [0, 0, H / 2], 4);
    const screen = new THREE.PlaneGeometry(wv * 0.84, hv * 0.84);
    screen.translate(0, 0, H + 0.0004);
    screen.applyMatrix4(basis);
    parts.push({ geo: screen, mat: M("dial", null, { sub, dial: w.dial, metal: metalName, photo: dialPhoto }) });
  } else {
    caseGeo = cylinder(R, H, [0, 0, 0], { seg: 40, rot: [Math.PI / 2, 0, 0] });
    caseGeo.translate(0, 0, H / 2);
    const dial = new THREE.CircleGeometry(R * (sub === "diver watch" ? 0.92 : 0.86), 40);
    dial.translate(0, 0, H + 0.0004);
    dial.applyMatrix4(basis);
    parts.push({ geo: dial, mat: M("dial", null, { sub, dial: w.dial, metal: metalName, photo: dialPhoto }) });
    if (sub === "diver watch" || sub === "chronograph") {
      const bezel = new THREE.TorusGeometry(R * 0.95, R * 0.08, 8, 40);
      bezel.translate(0, 0, H);
      bezel.applyMatrix4(basis);
      parts.push({ geo: bezel, mat: M("metal", sub === "diver watch" ? "#1c2233" : metalHex) });
    }
  }
  caseGeo.applyMatrix4(basis);
  parts.push({ geo: caseGeo, mat: M(metalName === "black" ? "matte" : "metal", metalHex) });
  const crown = cylinder(0.0022 * s, 0.004 * s, [square ? 0.018 * s : R + 0.0015, 0, H * 0.55], { seg: 12, rot: [0, 0, Math.PI / 2] });
  crown.applyMatrix4(basis);
  parts.push({ geo: crown, mat: M("metal", metalHex) });
  if (sub === "chronograph") {
    const push = mergeAll([-0.6, 0.6].map((a) => cylinder(0.0016 * s, 0.004 * s, [Math.cos(a) * (R + 0.0012), Math.sin(a) * (R + 0.0012), H * 0.55], { seg: 10, rot: [0, 0, Math.PI / 2 + a] })));
    push.applyMatrix4(basis);
    parts.push({ geo: push, mat: M("metal", metalHex) });
  }
  return parts;
}

export function buildBelt(body, item, { y, e }) {
  const hex = colorHex(item.color?.[0] || "brown");
  const h = 0.032 * body.s;
  const band = gridGeometry(3, 96, (i, j) => hangPoint(body, y - h / 2 + (h * i) / 3, (j / 96) * TAU - Math.PI, e + 0.003 + 0.001 * Math.sin((Math.PI * i) / 3)), { centerCol: 48, inside: [0, y, 0] });
  const front = hangPoint(body, y, 0, e + 0.006);
  const buckle = roundedBox(0.046 * body.s, h + 0.008, 0.006, 0.004, front, 3);
  const inner = roundedBox(0.03 * body.s, h - 0.008, 0.008, 0.002, [front[0], front[1], front[2] + 0.001], 2);
  return [{ geo: band, mat: M("leather", hex) }, { geo: buckle, mat: M("metal", "#c9ccd2") }, { geo: inner, mat: M("leather", hex) }];
}

export function buildSunglasses(body, item) {
  const head = body.head;
  const s = head.s;
  const [cx, cy, cz] = head.center;
  const frameHex = colorHex(item.color?.[0] || "black");
  const lensGeos = [];
  const frame = [];
  const y = head.eyeY + 0.001 * s;
  for (const sg of [1, -1]) {
    const x = sg * 0.033 * s;
    const z = head.frontZ(x, y) + 0.016 * s;
    const lens = new THREE.CircleGeometry(0.021 * s, 32);
    lens.scale(1.08, 0.82, 1);
    lens.rotateY(sg * 0.12);
    lens.translate(x + cx, y + cy, z + cz);
    lensGeos.push(lens);
    const rim = [];
    for (let k = 0; k <= 32; k++) {
      const a = (k / 32) * TAU;
      rim.push([x + cx + Math.cos(a) * 0.0228 * s * 1.08 * Math.cos(sg * 0.12), y + cy + Math.sin(a) * 0.0228 * s * 0.82, z + cz - Math.cos(a) * 0.0228 * s * Math.sin(sg * 0.12) * sg]);
    }
    frame.push(tubeGeometry(rim, 0.0018 * s, { radial: 6, caps: false }));
    const hinge = [x + sg * 0.024 * s + cx, y + 0.006 * s + cy, z - 0.004 * s + cz];
    const ear = [sg * (head.rx + 0.004 * s) + cx, y + 0.004 * s + cy, -0.02 * s + cz];
    frame.push(tubeGeometry([hinge, [sg * (head.rx + 0.006 * s) + cx, y + 0.006 * s + cy, 0.03 * s + cz], ear], 0.0016 * s, { radial: 6 }));
  }
  const bz = head.frontZ(0, y + 0.006 * s) + 0.012 * s;
  frame.push(tubeGeometry([[-0.012 * s + cx, y + 0.006 * s + cy, bz + cz], [cx, y + 0.009 * s + cy, bz + 0.002 * s + cz], [0.012 * s + cx, y + 0.006 * s + cy, bz + cz]], 0.0017 * s, { radial: 6 }));
  return [{ geo: mergeAll(lensGeos), mat: M("glass", "#1b1d22") }, { geo: mergeAll(frame), mat: M("plastic", frameHex) }];
}

export function buildCap(body, item, hairOffset) {
  const head = body.head;
  const s = head.s;
  const [cx, cy, cz] = head.center;
  const hex = colorHex(item.color?.[0] || "black");
  const off = (u, t) => {
    const p = head.surface(u, t);
    return Math.max(0.004, (hairOffset ? hairOffset(p[0], p[1], p[2]) : 0) + 0.0035);
  };
  const rows = 24;
  const cols = 64;
  const crown = gridGeometry(rows, cols, (i, j) => {
    const u = (i / rows) * 0.4;
    const t = (j / cols) * TAU - Math.PI;
    const p = head.surface(u, t, { features: false });
    const l = Math.hypot(p[0], p[1] - 0.0, p[2]) || 1;
    const o = off(u, t);
    const front = Math.max(0, Math.cos(t));
    const rise = 0.006 * s * front * smooth(0.25, 0.4, u);
    return [p[0] + (p[0] / l) * o + cx, p[1] + (p[1] / l) * o + rise + cy, p[2] + (p[2] / l) * o + cz];
  }, { centerCol: cols / 2, inside: head.center });
  const edgeY = Math.cos(Math.PI * 0.4) * head.ryTop;
  const brim = gridGeometry(6, 30, (i, j) => {
    const t = lerp(-1.15, 1.15, j / 30);
    const p = head.surface(0.4, t, { features: false });
    const o = off(0.4, t) + 0.002;
    const v = i / 6;
    const out = 0.075 * s * v * Math.cos(t * 0.75);
    const l = Math.hypot(p[0], p[2]) || 1;
    return [p[0] + (p[0] / l) * (o + out * 0.35) + Math.sin(t) * out * 0.25 + cx, edgeY + cy + 0.004 * s - 0.012 * s * v * v, p[2] + (p[2] / l) * o + out + cz];
  }, { centerCol: 15, inside: [cx, cy + 0.1, cz] });
  const button = ellipsoid(0.006 * s, 0.003 * s, 0.006 * s, [cx, cy + head.ryTop + off(0, 0) + 0.001, cz], { w: 12, h: 8 });
  return [{ geo: crown, mat: M("fabric", hex) }, { geo: brim, mat: M("fabric", hex) }, { geo: button, mat: M("fabric", hex) }];
}

export function buildBag(body, item) {
  const sub = item.category?.sub;
  const hex = colorHex(item.color?.[0] || "black");
  const s = body.s;
  const parts = [];
  const mat = sub === "backpack" ? M("fabric", hex) : M("leather", hex);
  if (sub === "backpack") {
    const k = body.torsoKeys(body.y.chest - 0.04);
    const c = [0, body.y.chest - 0.06, -k.db - 0.075 * s];
    parts.push({ geo: roundedBox(0.3 * s, 0.4 * s, 0.13 * s, 0.04 * s, c, 4), mat });
    parts.push({ geo: roundedBox(0.22 * s, 0.14 * s, 0.035 * s, 0.02 * s, [c[0], c[1] - 0.08 * s, c[2] - 0.075 * s], 3), mat });
    for (const sg of [1, -1]) {
      const pts = [];
      const N = 10;
      for (let q = 0; q <= N; q++) {
        const f = q / N;
        const ang = lerp(Math.PI - 0.55, 0.6, smooth(0, 1, f)) * sg;
        const y = f < 0.35 ? lerp(c[1] + 0.17 * s, body.y.shoulder + 0.03, f / 0.35) : lerp(body.y.shoulder + 0.03, body.y.chest - 0.1, (f - 0.35) / 0.65);
        pts.push(hangPoint(body, Math.min(y, body.y.neckBase - 0.025), ang, 0.03, { loose: 0.4 }));
      }
      parts.push({ geo: tubeGeometry(pts, 0.009 * s, { radial: 8, squash: 0.35 }), mat });
    }
    return parts;
  }
  if (sub === "tote bag") {
    const x = 0.25 * s;
    const c = [x, body.y.hip - 0.02, 0.01];
    parts.push({ geo: roundedBox(0.05 * s, 0.32 * s, 0.34 * s, 0.012, c, 3), mat });
    const pts = [[x, c[1] + 0.15 * s, 0.1 * s], [0.2 * s, body.y.chest, 0.08 * s], [0.14 * s, body.y.shoulder + 0.02, 0.0], [0.2 * s, body.y.chest, -0.08 * s], [x, c[1] + 0.15 * s, -0.08 * s]];
    parts.push({ geo: tubeGeometry(pts.map((p) => body.pushOut(p, 0.025)), 0.008 * s, { radial: 8, squash: 0.35 }), mat });
    return parts;
  }
  const { p } = body.armFrame(1);
  const hand = [-p[0] - 0.012, p[1] - 0.07 * s, p[2] + 0.01];
  const c = [hand[0] - 0.015, hand[1] - 0.12 * s, hand[2]];
  parts.push({ geo: roundedBox(0.09 * s, 0.19 * s, 0.27 * s, 0.025 * s, c, 4), mat });
  parts.push({ geo: roundedBox(0.093 * s, 0.07 * s, 0.24 * s, 0.02 * s, [c[0], c[1] + 0.06 * s, c[2]], 3), mat });
  parts.push({ geo: tubeGeometry([[c[0], c[1] + 0.09 * s, c[2] - 0.07 * s], [hand[0], hand[1] + 0.02, hand[2] - 0.02], [hand[0], hand[1] + 0.03, hand[2]], [hand[0], hand[1] + 0.02, hand[2] + 0.02], [c[0], c[1] + 0.09 * s, c[2] + 0.07 * s]], 0.0055 * s, { radial: 8 }), mat });
  parts.push({ geo: roundedBox(0.02 * s, 0.012 * s, 0.03 * s, 0.003, [c[0] - 0.047 * s, c[1] + 0.04 * s, c[2]], 2), mat: M("metal", "#d4af37") });
  return parts;
}

export function buildScarf(body, item) {
  const hex = colorHex(item.color?.[0] || "gray");
  const nb = body.y.neckBase;
  const ring = [];
  for (let k = 0; k <= 36; k++) {
    const t = (k / 36) * TAU;
    ring.push(body.pushOut([Math.sin(t) * 0.08 * body.s, nb + 0.012 + 0.008 * Math.cos(t), Math.cos(t) * 0.08 * body.s], 0.022));
  }
  const parts = [{ geo: tubeGeometry(ring, 0.024 * body.s, { radial: 14, caps: false, squash: 0.7 }), mat: M("knit", hex) }];
  for (const [sg, len] of [[1, 0.3], [-1, 0.24]]) {
    const pts = [];
    for (let q = 0; q <= 10; q++) pts.push(body.pushOut([sg * 0.05 * body.s, nb - 0.01 - (q / 10) * len, 0.08 * body.s + 0.01 * q * 0.1], 0.024));
    const g = gridGeometry(10, 6, (i, j) => {
      const p = pts[i];
      const w = (j / 6 - 0.5) * 0.075 * body.s;
      return [p[0] + w, p[1], p[2] + 0.004 * Math.sin((j / 6) * Math.PI)];
    }, { centerCol: 3, inside: [0, nb - 0.2, 0] });
    parts.push({ geo: g, mat: M("knit", hex) });
  }
  return parts;
}

export function buildTie(body, item, { e }) {
  const hex = colorHex(item.color?.[0] || "navy");
  const y0 = body.y.neckBase - 0.03;
  const y1 = body.y.waist + 0.02;
  const g = gridGeometry(20, 4, (i, j) => {
    const v = i / 20;
    const y = lerp(y0, y1, v);
    const w = lerp(0.034, 0.082, smooth(0, 0.9, v)) * body.s * (v > 0.96 ? 1 - (v - 0.96) * 12 : 1);
    const u = j / 4 - 0.5;
    const p = hangPoint(body, y, tAtX(body, y, u * w), (e ? e(y, 0) : 0.008) + 0.004 + 0.002 * (1 - Math.abs(u) * 2));
    return [p[0], p[1] - (v > 0.96 ? Math.abs(u) * 0.03 * body.s : 0), p[2]];
  }, { centerCol: 2, inside: [0, body.y.chest, 0] });
  const knotP = hangPoint(body, y0 + 0.01, 0, (e ? e(y0, 0) : 0.008) + 0.01);
  const knot = roundedBox(0.032 * body.s, 0.03 * body.s, 0.016 * body.s, 0.006, knotP, 3);
  return [{ geo: g, mat: M("silk", hex) }, { geo: knot, mat: M("silk", hex) }];
}

export function buildJewellery(body, item, { over = 0 } = {}) {
  const sub = item.category?.sub;
  const hex = colorHex(item.color?.[0] || "gold");
  const metalHex = METAL_HEX[item.color?.[0]] || (/(gold|silver|rose)/.test(item.color?.[0] || "") ? hex : "#d4af37");
  const s = body.s;
  if (sub === "bracelet") {
    const { p, side: sv, fwd } = body.armFrame(0.95);
    const r = body.armR(0.95) + 0.004 + over;
    const pts = [];
    for (let k = 0; k <= 32; k++) {
      const a = (k / 32) * TAU;
      const c = Math.cos(a) * r;
      const d = Math.sin(a) * r * 0.85;
      pts.push([-(p[0] + sv[0] * c + fwd[0] * d), p[1] + sv[1] * c + fwd[1] * d, p[2] + sv[2] * c + fwd[2] * d]);
    }
    return [{ geo: tubeGeometry(pts, 0.0022 * s, { radial: 8, caps: false }), mat: M("metal", metalHex) }];
  }
  if (sub === "necklace") {
    const pts = [];
    for (let k = 0; k <= 40; k++) {
      const t = (k / 40) * TAU - Math.PI;
      const front = Math.max(0, Math.cos(t));
      pts.push(body.pushOut([Math.sin(t) * 0.07 * s, body.y.neckBase - 0.01 - 0.07 * front ** 3 * s, Math.cos(t) * 0.07 * s], 0.012));
    }
    const pend = pts[20];
    return [
      { geo: tubeGeometry(pts, 0.0012 * s, { radial: 6, caps: false }), mat: M("metal", metalHex) },
      { geo: ellipsoid(0.007 * s, 0.009 * s, 0.003 * s, [pend[0], pend[1] - 0.009 * s, pend[2] + 0.002], { w: 14, h: 10 }), mat: M("metal", metalHex) },
    ];
  }
  if (sub === "earrings") {
    const head = body.head;
    const [cx, cy, cz] = head.center;
    const geos = [-1, 1].map((sg) => {
      const g = new THREE.TorusGeometry(0.009 * s, 0.0012 * s, 6, 20);
      g.rotateY(Math.PI / 2);
      g.translate(sg * head.rx * 0.98 + cx, cy - 0.05 * s, cz - 0.012 * s);
      return g;
    });
    return [{ geo: mergeAll(geos), mat: M("metal", metalHex) }];
  }
  return [];
}

export function buildAccessory(body, item, ctx) {
  const sub = item.category?.sub;
  switch (sub) {
    case "belt": return buildBelt(body, item, ctx.belt);
    case "sunglasses": return buildSunglasses(body, item);
    case "cap": return buildCap(body, item, ctx.hairOffset);
    case "handbag":
    case "backpack":
    case "tote bag": return buildBag(body, item);
    case "scarf": return buildScarf(body, item);
    case "tie": return ctx.collar === "shirt" ? buildTie(body, item, { e: ctx.topE }) : [];
    case "bracelet":
    case "necklace":
    case "earrings": return buildJewellery(body, item, { over: sub === "bracelet" ? ctx.wristE || 0 : 0 });
    default: return [];
  }
}

export { clamp };
