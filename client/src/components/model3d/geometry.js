import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const TAU = Math.PI * 2;
export const clamp = (x, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const gauss = (x, sigma) => Math.exp(-0.5 * (x / sigma) ** 2);
/** Superellipse helpers: x = ses(t, n), z = sec(t, n) traces |x|^n + |z|^n = 1 as t goes round. */
export const ses = (t, n) => {
  const s = Math.sin(t);
  return Math.sign(s) * Math.abs(s) ** (2 / n);
};
export const sec = (t, n) => {
  const c = Math.cos(t);
  return Math.sign(c) * Math.abs(c) ** (2 / n);
};

/** Monotone cubic (Fritsch–Carlson) through [x, value] keys; values can be numbers or flat objects of numbers. */
export function curve(keys) {
  const ks = [...keys].sort((a, b) => a[0] - b[0]);
  const xs = ks.map((k) => k[0]);
  const isObj = typeof ks[0][1] === "object";
  const fields = isObj ? Object.keys(ks[0][1]) : [null];
  const tracks = fields.map((f) => {
    const ys = ks.map((k) => (f === null ? k[1] : k[1][f]));
    const n = xs.length;
    const d = [];
    for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i] || 1e-9));
    const m = new Array(n);
    m[0] = d[0] ?? 0;
    m[n - 1] = d[n - 2] ?? 0;
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) {
        m[i] = 0;
        m[i + 1] = 0;
        continue;
      }
      const a = m[i] / d[i];
      const b = m[i + 1] / d[i];
      const h = a * a + b * b;
      if (h > 9) {
        const t = 3 / Math.sqrt(h);
        m[i] = t * a * d[i];
        m[i + 1] = t * b * d[i];
      }
    }
    return { ys, m };
  });
  const evalTrack = ({ ys, m }, x) => {
    const n = xs.length;
    if (n === 1 || x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
  if (!isObj) return (x) => evalTrack(tracks[0], x);
  return (x) => {
    const out = {};
    fields.forEach((f, i) => (out[f] = evalTrack(tracks[i], x)));
    return out;
  };
}

// ─── Noise ────────────────────────────────────────────────────────────────────

function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
/** Smooth value noise in [-1, 1]. */
export function noise3(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  // Quintic fade: with a cubic one the curvature jumps on every lattice plane, which shows as lines on glossy surfaces.
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const u = fade(fx);
  const v = fade(fy);
  const w = fade(fz);
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), u);
  const x10 = lerp(c(0, 1, 0), c(1, 1, 0), u);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), u);
  const x11 = lerp(c(0, 1, 1), c(1, 1, 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w) * 2 - 1;
}
export function fbm(x, y, z, oct = 3) {
  let a = 0.5;
  let f = 1;
  let s = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise3(x * f, y * f, z * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}
/** Deterministic pseudo-random sequence for scattering strands, buttons, etc. */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Grid surfaces ────────────────────────────────────────────────────────────

/**
 * Builds a (rows+1)×(cols+1) vertex grid from fn(i, j) → [x, y, z] (or null to leave a hole).
 * UVs are physical (metres): u is arc length from `centerCol`, v is arc length up the grid, so fabric
 * textures keep a constant real-world scale on every garment. Seams and poles get shared normals.
 * Faces are oriented outward from `inside` (default: the grid's centroid) unless `flip` is given.
 */
export function gridGeometry(rows, cols, fn, { centerCol = 0, keep, flip, inside, uvScale = 1 } = {}) {
  const W = cols + 1;
  const count = (rows + 1) * W;
  const pos = new Float32Array(count * 3);
  const valid = new Uint8Array(count);
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= cols; j++) {
      const p = fn(i, j);
      const k = i * W + j;
      if (p) {
        pos[k * 3] = p[0];
        pos[k * 3 + 1] = p[1];
        pos[k * 3 + 2] = p[2];
        valid[k] = 1;
      }
    }
  }
  const dist = (a, b) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);

  const uv = new Float32Array(count * 2);
  const cc = clamp(Math.round(centerCol), 0, cols);
  for (let i = 0; i <= rows; i++) {
    let acc = 0;
    for (let j = cc + 1; j <= cols; j++) {
      const a = i * W + j - 1;
      const b = i * W + j;
      if (valid[a] && valid[b]) acc += dist(a, b);
      uv[b * 2] = acc;
    }
    acc = 0;
    for (let j = cc - 1; j >= 0; j--) {
      const a = i * W + j + 1;
      const b = i * W + j;
      if (valid[a] && valid[b]) acc -= dist(a, b);
      uv[b * 2] = acc;
    }
  }
  for (let j = 0; j <= cols; j++) {
    let acc = 0;
    for (let i = 1; i <= rows; i++) {
      const a = (i - 1) * W + j;
      const b = i * W + j;
      if (valid[a] && valid[b]) acc += dist(a, b);
      uv[b * 2 + 1] = acc;
    }
  }
  if (uvScale !== 1) for (let k = 0; k < uv.length; k++) uv[k] *= uvScale;

  const idx = [];
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * W + j;
      const b = a + 1;
      const c = a + W + 1;
      const d = a + W;
      if (!(valid[a] && valid[b] && valid[c] && valid[d])) continue;
      if (keep) {
        const m = [0, 1, 2].map((q) => (pos[a * 3 + q] + pos[c * 3 + q]) / 2);
        if (!keep(i, j, m)) continue;
      }
      idx.push(a, b, c, a, c, d);
    }
  }

  let reverse = Boolean(flip);
  if (flip === undefined) {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    let n = 0;
    if (inside) [cx, cy, cz] = inside;
    else {
      for (let k = 0; k < count; k++) {
        if (!valid[k]) continue;
        cx += pos[k * 3];
        cy += pos[k * 3 + 1];
        cz += pos[k * 3 + 2];
        n++;
      }
      cx /= n || 1;
      cy /= n || 1;
      cz /= n || 1;
    }
    let score = 0;
    const A = new THREE.Vector3();
    const B = new THREE.Vector3();
    const C = new THREE.Vector3();
    for (let t = 0; t < idx.length; t += 3) {
      A.fromArray(pos, idx[t] * 3);
      B.fromArray(pos, idx[t + 1] * 3);
      C.fromArray(pos, idx[t + 2] * 3);
      const nx = (B.y - A.y) * (C.z - A.z) - (B.z - A.z) * (C.y - A.y);
      const ny = (B.z - A.z) * (C.x - A.x) - (B.x - A.x) * (C.z - A.z);
      const nz = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
      score += nx * (A.x - cx) + ny * (A.y - cy) + nz * (A.z - cz);
    }
    reverse = score < 0;
  }
  if (reverse) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  shareNormals(geo, rows, cols, valid);
  return geo;
}

/** Averages normals of coincident vertices on the wrap seam (first/last column) and at poles (collapsed rows). */
function shareNormals(geo, rows, cols, valid) {
  const W = cols + 1;
  const p = geo.attributes.position.array;
  const nrm = geo.attributes.normal.array;
  const same = (a, b) => Math.abs(p[a * 3] - p[b * 3]) + Math.abs(p[a * 3 + 1] - p[b * 3 + 1]) + Math.abs(p[a * 3 + 2] - p[b * 3 + 2]) < 1e-6;
  const avg = (list) => {
    let x = 0;
    let y = 0;
    let z = 0;
    for (const k of list) {
      x += nrm[k * 3];
      y += nrm[k * 3 + 1];
      z += nrm[k * 3 + 2];
    }
    const l = Math.hypot(x, y, z) || 1;
    for (const k of list) {
      nrm[k * 3] = x / l;
      nrm[k * 3 + 1] = y / l;
      nrm[k * 3 + 2] = z / l;
    }
  };
  for (let i = 0; i <= rows; i++) {
    const a = i * W;
    const b = i * W + cols;
    if (valid[a] && valid[b] && same(a, b)) avg([a, b]);
    if (valid[a] && valid[a + 1] && same(a, a + 1) && same(a, i * W + (cols >> 1))) {
      const row = [];
      for (let j = 0; j <= cols; j++) if (valid[i * W + j]) row.push(i * W + j);
      avg(row);
    }
  }
}

// ─── Tubes and primitives ─────────────────────────────────────────────────────

/** A swept tube along a smooth path through `points`; radius may be a function of t ∈ [0, 1]. */
export function tubeGeometry(points, radius, { radial = 10, segments, squash = 1, caps = true, twist = 0, profile } = {}) {
  const vecs = points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p)));
  const path = new THREE.CatmullRomCurve3(vecs, false, "centripetal");
  const segs = segments || Math.max(6, Math.round(path.getLength() / 0.008));
  const frames = path.computeFrenetFrames(segs, false);
  const rf = typeof radius === "function" ? radius : () => radius;
  const capRows = caps ? 3 : 0;
  const rows = segs + capRows * 2;
  const P = new THREE.Vector3();
  return gridGeometry(rows, radial, (i, j) => {
    let k = i - capRows;
    let t;
    let r;
    let along = 0;
    if (k < 0) {
      t = 0;
      const q = (capRows + k) / capRows;
      r = rf(0) * Math.sin((q * Math.PI) / 2);
      along = -rf(0) * Math.cos((q * Math.PI) / 2) * 0.7;
      k = 0;
    } else if (k > segs) {
      t = 1;
      const q = (k - segs) / capRows;
      r = rf(1) * Math.cos((q * Math.PI) / 2);
      along = rf(1) * Math.sin((q * Math.PI) / 2) * 0.7;
      k = segs;
    } else {
      t = k / segs;
      r = rf(t);
    }
    path.getPointAt(t, P);
    const a = (j / radial) * TAU + twist * t;
    const N = frames.normals[k];
    const B = frames.binormals[k];
    const T = frames.tangents[k];
    const pr = profile ? profile(t, a) : 1;
    const c = Math.cos(a) * r * pr;
    const s = Math.sin(a) * r * squash * pr;
    return [P.x + N.x * c + B.x * s + T.x * along, P.y + N.y * c + B.y * s + T.y * along, P.z + N.z * c + B.z * s + T.z * along];
  }, { centerCol: radial / 2 });
}

/** Merges geometries (indexed or not) into one indexed geometry with position/normal/uv (+color if any has it). */
export function mergeAll(geos) {
  const list = geos.filter(Boolean);
  if (!list.length) return new THREE.BufferGeometry();
  const withColor = list.some((g) => g.attributes.color);
  let nv = 0;
  let ni = 0;
  for (const g of list) {
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3);
  const nrm = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);
  const col = withColor ? new Float32Array(nv * 3).fill(1) : null;
  const idx = new Uint32Array(ni);
  let vo = 0;
  let io = 0;
  for (const g of list) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array.subarray(0, n * 3), vo * 3);
    nrm.set(g.attributes.normal.array.subarray(0, n * 3), vo * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, n * 2), vo * 2);
    if (col && g.attributes.color) {
      const c = g.attributes.color;
      for (let k = 0; k < n; k++) {
        col[(vo + k) * 3] = c.getX(k);
        col[(vo + k) * 3 + 1] = c.getY(k);
        col[(vo + k) * 3 + 2] = c.getZ(k);
      }
    }
    if (g.index) {
      const a = g.index.array;
      for (let k = 0; k < a.length; k++) idx[io + k] = a[k] + vo;
      io += a.length;
    } else {
      for (let k = 0; k < n; k++) idx[io + k] = vo + k;
      io += n;
    }
    vo += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  if (col) out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

export function ellipsoid(rx, ry, rz, [x, y, z] = [0, 0, 0], { w = 20, h = 14, rot } = {}) {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
  g.translate(x, y, z);
  return g;
}

export function roundedBox(w, h, d, r, [x, y, z] = [0, 0, 0], seg = 3, rot) {
  const g = new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
  g.translate(x, y, z);
  return g;
}

export function cylinder(r, h, [x, y, z] = [0, 0, 0], { seg = 16, rot, r2 } = {}) {
  const g = new THREE.CylinderGeometry(r2 ?? r, r, h, seg);
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
  g.translate(x, y, z);
  return g;
}

/** Orients a geometry built around +Y so that +Y points along `dir`, then moves it to `at`. */
export function placeAlong(geo, at, dir, up = [0, 0, 1]) {
  const Y = new THREE.Vector3(...dir).normalize();
  const Z0 = new THREE.Vector3(...up);
  const X = new THREE.Vector3().crossVectors(Y, Z0).normalize();
  const Z = new THREE.Vector3().crossVectors(X, Y).normalize();
  const m = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(...at);
  geo.applyMatrix4(m);
  return geo;
}
