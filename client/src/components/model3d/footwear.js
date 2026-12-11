import { footPoint, footPose, footRow } from "./body";
import { cylinder, gridGeometry, lerp, mergeAll, roundedBox, smooth, TAU, tubeGeometry } from "./geometry";

// Shoes are built on the same posed foot surface as the skin, so heels point the foot and lift the body.

const SHOE = {
  sneakers: { sole: 0.026, heel: 0.008, collar: 0.062, vamp: 0.44, laces: 6, stripe: true, sock: true, spring: 0.008 },
  "sports shoes": { sole: 0.032, heel: 0.012, collar: 0.066, vamp: 0.42, laces: 6, stripe: true, sock: true, spring: 0.012, mesh: true },
  "formal shoes": { sole: 0.011, heel: 0.024, collar: 0.05, vamp: 0.46, laces: 4, toeCap: true, block: true, gloss: 0.8 },
  loafers: { sole: 0.011, heel: 0.02, collar: 0.044, vamp: 0.38, strap: true, block: true, gloss: 0.6, foot: true },
  boots: { sole: 0.022, heel: 0.026, collar: 1, vamp: 0.3, laces: 7, shaft: true, block: true },
  heels: { sole: 0.006, heel: 0.078, collar: 0.03, vamp: 0.66, stiletto: true, open: true, gloss: 0.7 },
  flats: { sole: 0.006, heel: 0.004, collar: 0.03, vamp: 0.62, bow: true, open: true },
  juttis: { sole: 0.007, heel: 0.002, collar: 0.034, vamp: 0.5, pointed: true, open: true },
  sandals: { sole: 0.016, heel: 0.004, straps: true, open: true, bare: true },
  kolhapuris: { sole: 0.012, heel: 0.003, tstrap: true, open: true, bare: true },
};

export function shoeInfo(sub) {
  return SHOE[sub] || SHOE.sneakers;
}

export function shoePose(body, sub) {
  const info = SHOE[sub];
  if (!info) return footPose(body, 0);
  const pose = footPose(body, info.heel);
  pose.lift += info.sole;
  pose.sole = info.sole;
  return pose;
}

/** The upper's rounded outline seen from above, pushed out by `lip` along its normal, with the sole's top and bottom heights. */
function soleOutline(body, side, pose, { thick, spring = 0, lip = 0.003 }) {
  const edge = (t) => {
    const L = footPoint(body, side, t, -Math.PI / 2, 0.005, pose);
    const R = footPoint(body, side, t, Math.PI / 2, 0.005, pose);
    return { cx: (L[0] + R[0]) / 2, hw: Math.abs(R[0] - L[0]) / 2, z: (L[2] + R[2]) / 2 };
  };
  return (t) => {
    const o = edge(t);
    const p = edge(Math.max(0, t - 0.004));
    const q = edge(Math.min(1, t + 0.004));
    const dz = q.z - p.z;
    const dh = q.hw - p.hw;
    const n = Math.hypot(dz, dh) || 1;
    const top = footPoint(body, side, t, Math.PI, 0.002, pose)[1] + 0.001;
    return { cx: o.cx, hw: o.hw + (lip * dz) / n, z: o.z - (lip * dh) / n, top, bot: Math.max(0, top - thick) + spring * smooth(0.78, 1, t) };
  };
}

const ses6 = (v) => Math.sign(v) * Math.abs(v) ** (2 / 6);

function sole(body, side, pose, { thick, spring = 0, mat = "sole" }) {
  const rows = 44;
  const cols = 20;
  const at = soleOutline(body, side, pose, { thick, spring });
  return {
    geo: gridGeometry(rows, cols, (i, j) => {
      const o = at(footRow(i / rows));
      const a = (j / cols) * TAU - Math.PI;
      return [o.cx + o.hw * ses6(Math.sin(a)), lerp(o.bot, o.top, 0.5 + 0.5 * ses6(Math.cos(a))), o.z];
    }, { centerCol: cols / 2 }),
    mat,
  };
}

/** A block heel under the back of the sole, following its rounded outline, with a flat front (breast). */
function blockHeel(body, side, pose, { thick, length = 0.27 }) {
  const rows = 14;
  const cols = 20;
  const at = soleOutline(body, side, pose, { thick, lip: 0.0015 });
  return gridGeometry(rows + 1, cols, (i, j) => {
    const o = at(length * footRow(Math.min(i, rows) / rows / 2) * 2);
    const k = i > rows ? 0 : 1;
    const a = (j / cols) * TAU - Math.PI;
    const top = o.bot + 0.002;
    return [o.cx + o.hw * k * ses6(Math.sin(a)), lerp(0, top, 0.5 + 0.5 * k * ses6(Math.cos(a))), o.z];
  }, { centerCol: cols / 2 });
}

/**
 * Upper over the foot. Without `keep(t, y, u)`, the opening is everything above the collar line behind
 * the vamp; its edge vertices sit exactly on that line, so the collar is a smooth curve, not a staircase.
 */
function upper(body, side, pose, { e = 0.004, collar, vamp, t0 = 0, t1 = 1, keep }) {
  const full = t0 === 0 && t1 === 1;
  const rows = full ? 52 : 40;
  const cols = 28;
  const W = cols + 1;
  const tAt = (f) => lerp(t0, t1, full ? footRow(f) : f);
  const baseY = (t) => footPoint(body, side, t, Math.PI, 0, pose)[1];
  // Half-angle of the opening either side of the top of the foot at t (0 where the upper is closed).
  const opening = (t) => {
    if (keep || collar === undefined || t >= vamp) return 0;
    const b = baseY(t);
    const h = collar - 0.012 * smooth(0, vamp, t) * (1 - smooth(vamp * 0.7, vamp, t));
    const above = (a) => footPoint(body, side, t, a, e, pose)[1] - b >= h;
    if (!above(0)) return 0;
    let lo = 0;
    let hi = Math.PI;
    for (let n = 0; n < 16; n++) {
      const mid = (lo + hi) / 2;
      if (above(mid)) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const open = new Uint8Array((rows + 1) * W);
  let rowT = -1;
  let rowOpen = 0;
  return gridGeometry(rows, cols, (i, j) => {
    const t = tAt(i / rows);
    if (t !== rowT) [rowT, rowOpen] = [t, opening(t)];
    let a = (j / cols) * TAU - Math.PI;
    if (Math.abs(a) < rowOpen) {
      a = a < 0 ? -rowOpen : rowOpen;
      open[i * W + j] = 1;
    }
    return footPoint(body, side, t, a, e, pose);
  }, {
    centerCol: cols / 2,
    keep: (i, j, m) => {
      if (keep) return keep(tAt((i + 0.5) / rows), m[1] - baseY(tAt((i + 0.5) / rows)), (j + 0.5) / cols);
      const k = i * W + j;
      return !(open[k] && open[k + 1] && open[k + W] && open[k + W + 1]);
    },
  });
}

export function buildShoes(body, spec, pose) {
  const sub = spec.sub;
  const info = SHOE[sub] || SHOE.sneakers;
  const parts = [];
  for (const side of [1, -1]) {
    parts.push(sole(body, side, pose, { thick: info.sole, spring: info.spring || 0, mat: info.gloss ? "heel" : "sole" }));
    if (info.block || info.stiletto) {
      const B = footPoint(body, side, 0.08, Math.PI, 0, pose);
      const h = Math.max(0.006, B[1] - info.sole * 0.5);
      if (info.stiletto) {
        const g = cylinder(0.0045, h, [B[0], h / 2, B[2] - 0.012], { seg: 12, r2: 0.011 });
        parts.push({ geo: g, mat: "heel" });
      } else {
        parts.push({ geo: blockHeel(body, side, pose, { thick: info.sole }), mat: "heel" });
      }
    }
    if (info.bare) {
      if (info.straps) {
        for (const [t, w] of [[0.6, 0.045], [0.77, 0.03]]) {
          parts.push({ geo: upper(body, side, pose, { e: 0.0035, t0: t - w / 2, t1: t + w / 2, keep: (tt, y) => y > 0.004 }), mat: "main" });
        }
        const ring = [];
        for (let k = 0; k <= 24; k++) ring.push(body.legPoint(side, 0.965, (k / 24) * TAU - Math.PI, 0.003).map((v, i) => (i === 1 ? v + pose.lift : v)));
        parts.push({ geo: tubeGeometry(ring, 0.004, { radial: 6, caps: false, squash: 0.5 }), mat: "main" });
      }
      if (info.tstrap) {
        parts.push({ geo: upper(body, side, pose, { e: 0.0035, t0: 0.46, t1: 0.54, keep: (tt, y) => y > 0.003 }), mat: "main" });
        const toe = footPoint(body, side, 0.86, -side * 0.9, 0.004, pose);
        const ring = [];
        for (let k = 0; k <= 16; k++) {
          const a = (k / 16) * TAU;
          ring.push([toe[0] + Math.cos(a) * 0.01, toe[1] + 0.002 + Math.sin(a) * 0.006, toe[2]]);
        }
        parts.push({ geo: tubeGeometry(ring, 0.0028, { radial: 6, caps: false }), mat: "main" });
        const mid = footPoint(body, side, 0.5, 0, 0.004, pose);
        parts.push({ geo: tubeGeometry([mid, [mid[0] * 0.98 + (toe[0] - mid[0]) * 0.5, mid[1] - 0.012, (mid[2] + toe[2]) / 2], toe], 0.003, { radial: 6 }), mat: "main" });
      }
      continue;
    }
    if (info.shaft) {
      const g = gridGeometry(18, 28, (i, j) => {
        const t = lerp(0.84, 0.985, i / 18);
        const p = body.legPoint(side, t, (j / 28) * TAU - Math.PI, 0.008 + 0.006 * smooth(0.9, 0.84, t));
        return [p[0], p[1] + pose.lift, p[2]];
      }, { centerCol: 14 });
      parts.push({ geo: g, mat: "main" });
      parts.push({ geo: upper(body, side, pose, { e: 0.005, keep: () => true }), mat: "main" });
    } else {
      const keep = info.open
        ? (t, y) => (t >= info.vamp ? y < 0.05 : t < 0.14 ? y < info.collar + 0.012 : y < info.collar * (sub === "heels" ? 0.55 : 0.9))
        : undefined;
      parts.push({ geo: upper(body, side, pose, { e: info.gloss ? 0.0035 : 0.0045, collar: info.collar, vamp: info.vamp, keep }), mat: "main" });
      // A closed shoe has no foot inside it, so whatever shows past the collar needs a surface to show.
      if (!info.open && !info.foot) parts.push({ geo: upper(body, side, pose, { e: 0.001, t0: 0, t1: info.vamp + 0.08, collar: info.collar - 0.004, vamp: info.vamp }), mat: info.sock ? "sock" : "lining" });
    }
    if (info.sock && !info.shaft) {
      const g = gridGeometry(6, 24, (i, j) => {
        const t = lerp(0.9, 0.99, i / 6);
        const p = body.legPoint(side, t, (j / 24) * TAU - Math.PI, 0.0022);
        return [p[0], p[1] + pose.lift, p[2]];
      }, { centerCol: 12 });
      parts.push({ geo: g, mat: "sock" });
    }
    if (info.laces) {
      const geos = [];
      const n = info.laces;
      const t0 = info.shaft ? 0.32 : info.vamp + 0.02;
      const t1 = info.shaft ? 0.62 : info.vamp + 0.24;
      for (let k = 0; k < n; k++) {
        const t = lerp(t0, t1, k / Math.max(1, n - 1));
        const A = footPoint(body, side, t, -0.42, 0.0075, pose);
        const B = footPoint(body, side, t + 0.025, 0.42, 0.0075, pose);
        const M = footPoint(body, side, t + 0.012, 0, 0.0095, pose);
        geos.push(tubeGeometry([A, M, B], 0.0016, { radial: 5 }));
        const C = footPoint(body, side, t + 0.025, -0.42, 0.0075, pose);
        const D = footPoint(body, side, t, 0.42, 0.0075, pose);
        geos.push(tubeGeometry([C, M, D], 0.0016, { radial: 5 }));
      }
      parts.push({ geo: mergeAll(geos), mat: "lace" });
      parts.push({ geo: upper(body, side, pose, { e: 0.0058, t0: t0 - 0.06, t1: t1 + 0.02, keep: (t, y, u) => Math.abs(u - 0.5) < 0.12 }), mat: info.mesh ? "accent" : "main" });
    }
    if (info.stripe) {
      for (const sg of [1, -1]) {
        parts.push({
          geo: upper(body, side, pose, {
            e: 0.0056,
            t0: 0.22,
            t1: 0.74,
            keep: (t, y, u) => {
              const a = (u - 0.5) * TAU;
              const c = sg * lerp(1.55, 1.05, (t - 0.22) / 0.52);
              return Math.abs(a - c) < 0.16 * (1 - Math.abs(t - 0.48) * 1.2);
            },
          }),
          mat: "accent",
        });
      }
    }
    if (info.toeCap) {
      const ring = [];
      for (let k = 0; k <= 20; k++) ring.push(footPoint(body, side, 0.83, lerp(-1.9, 1.9, k / 20), 0.0045, pose));
      parts.push({ geo: tubeGeometry(ring, 0.0011, { radial: 5 }), mat: "thread" });
    }
    if (info.strap) {
      parts.push({ geo: upper(body, side, pose, { e: 0.0062, t0: 0.5, t1: 0.56, keep: (t, y) => y > 0.02 }), mat: "main" });
    }
    if (info.bow) {
      const p = footPoint(body, side, info.vamp + 0.01, 0, 0.006, pose);
      parts.push({ geo: mergeAll([roundedBox(0.022, 0.008, 0.006, 0.003, [p[0], p[1], p[2]], 2), roundedBox(0.006, 0.008, 0.008, 0.002, [p[0], p[1], p[2] + 0.002], 2)]), mat: "accent" });
    }
    if (info.pointed) {
      const tip = footPoint(body, side, 0.995, 0, 0.004, pose);
      parts.push({ geo: tubeGeometry([[tip[0], tip[1], tip[2] - 0.01], [tip[0], tip[1] + 0.004, tip[2] + 0.012], [tip[0], tip[1] + 0.016, tip[2] + 0.018]], (t) => 0.007 * (1 - t) + 0.001, { radial: 8 }), mat: "main" });
    }
  }
  return { parts, bare: Boolean(info.bare || info.open || info.foot) };
}
