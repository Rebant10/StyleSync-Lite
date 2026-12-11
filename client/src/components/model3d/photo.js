import * as THREE from "three";
import { loadSwatch } from "./textures";

// The real item photo (the background-removed cut-out saved at upload) prepared for projecting onto the
// model. Tops and dresses are straightened row by row so flat-lay sleeves don't squash the print onto
// the chest, shoes are turned toe-right, and a watch photo gives its dial. Gaps are filled with nearby
// colour so a silhouette that doesn't quite match the model never shows a hole.

const MAX = 384;
const ALPHA = 96;
const ready = new Map();
const jobs = new Map();
const textures = new Map();

const SKIP = new Set(["jumpsuit", "co-ord set", "saree", "lehenga", "sherwani"]);

/** How an item's photo is laid onto the model, or null when it isn't. */
export function photoMode(main, sub) {
  if (main === "footwear") return "shoe";
  if (main === "watch") return "dial";
  if (main === "bottom") return sub === "skirt" || sub === "midi skirt" ? "torso" : "legs";
  if (main === "top" || main === "outerwear" || main === "onepiece") return SKIP.has(sub) ? null : "torso";
  return null;
}

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

const ctx2d = (c) => c.getContext("2d", { willReadFrequently: true });
const median = (a) => (a.length ? [...a].sort((p, q) => p - q)[a.length >> 1] : 0);

/** The photo cropped to the item (alpha > ALPHA), at most MAX px; cut from the full-size photo so a small item stays sharp. */
function readImage(img) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return null;
  const k = Math.min(1, MAX / Math.max(iw, ih));
  const w = Math.max(8, Math.round(iw * k));
  const h = Math.max(8, Math.round(ih * k));
  const c = makeCanvas(w, h);
  ctx2d(c).drawImage(img, 0, 0, w, h);
  const d = ctx2d(c).getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] <= ALPHA) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < x0 + 4 || y1 < y0 + 4) return null;
  const sx = Math.max(0, x0 / k - 1);
  const sy = Math.max(0, y0 / k - 1);
  const sw = Math.min(iw - sx, (x1 + 1) / k + 1 - sx);
  const sh = Math.min(ih - sy, (y1 + 1) / k + 1 - sy);
  const k2 = Math.min(1, MAX / Math.max(sw, sh));
  const bw = Math.max(8, Math.round(sw * k2));
  const bh = Math.max(8, Math.round(sh * k2));
  const crop = makeCanvas(bw, bh);
  ctx2d(crop).drawImage(img, sx, sy, sw, sh, 0, 0, bw, bh);
  return { c: crop, w: bw, h: bh, d: ctx2d(crop).getImageData(0, 0, bw, bh).data };
}

/**
 * Drops the specks, logos and background scraps that background removal often leaves around the item.
 * `only` keeps just the biggest piece (one shoe out of a photo of the pair).
 */
function mainPiece(src, only = false) {
  const { w, h, d } = src;
  const label = new Int32Array(w * h).fill(-1);
  const stack = new Int32Array(w * h);
  const sizes = [];
  for (let i = 0; i < w * h; i++) {
    if (label[i] >= 0 || d[i * 4 + 3] <= ALPHA) continue;
    const id = sizes.length;
    let n = 0;
    let top = 0;
    stack[top++] = i;
    label[i] = id;
    while (top) {
      const p = stack[--top];
      n++;
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q < 0 || q >= w * h || label[q] >= 0 || d[q * 4 + 3] <= ALPHA) continue;
        label[q] = id;
        stack[top++] = q;
      }
    }
    sizes.push(n);
  }
  if (sizes.length < 2) return src;
  const biggest = Math.max(...sizes);
  const total = sizes.reduce((s, n) => s + n, 0);
  const big = sizes.filter((n) => n >= biggest * 0.08).reduce((s, n) => s + n, 0);
  // More than specks would go: the item itself came out in pieces, so leave it as it is.
  if (big < total * 0.9) return { ...src, broken: true };
  if (only && biggest < big * 0.35) return { ...src, broken: true };
  const keep = sizes.map((n) => (only ? n === biggest : n >= biggest * 0.08));
  const c = makeCanvas(w, h);
  const ctx = ctx2d(c);
  const img = ctx.createImageData(w, h);
  img.data.set(d);
  for (let i = 0; i < w * h; i++) if (label[i] < 0 || !keep[label[i]]) img.data[i * 4 + 3] = 0;
  ctx.putImageData(img, 0, 0);
  return readImage(c) || src;
}

/**
 * Turns an elongated item (a shoe, a watch on its strap) so its long axis runs across the image.
 * `snap` only straightens to the nearest of across/upright, which keeps a watch face's 12 at the top.
 * Without it, only clearly long items are turned: a boot's L-shaped side view has no single long axis.
 */
function straighten(src, snap = false) {
  const { w, h, d } = src;
  let n = 0;
  let mx = 0;
  let my = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] <= ALPHA) continue;
      n++;
      mx += x;
      my += y;
    }
  }
  if (n < 32) return src;
  mx /= n;
  my /= n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] <= ALPHA) continue;
      sxx += (x - mx) ** 2;
      syy += (y - my) ** 2;
      sxy += (x - mx) * (y - my);
    }
  }
  const tr = sxx + syy;
  const gap = Math.sqrt((sxx - syy) ** 2 + 4 * sxy * sxy);
  // A round, face-on item has no long axis to go by.
  if ((tr + gap) / Math.max(1e-6, tr - gap) < (snap ? 1.6 : 2.5)) return src;
  let ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  if (snap) ang -= Math.round(ang / (Math.PI / 2)) * (Math.PI / 2);
  // Steeper than this is a front view or a shoe standing on its heel, not a tilted side view.
  if (Math.abs(ang) < 0.12 || Math.abs(ang) > 1.05) return src;
  const cos = Math.abs(Math.cos(ang));
  const sin = Math.abs(Math.sin(ang));
  const c = makeCanvas(Math.ceil(w * cos + h * sin) + 2, Math.ceil(w * sin + h * cos) + 2);
  const ctx = ctx2d(c);
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(-ang);
  ctx.drawImage(src.c, -w / 2, -h / 2);
  return readImage(c) || src;
}

/** CIE Lab of an sRGB pixel (0–255). */
function lab(r, g, b) {
  const lin = (v) => {
    v /= 255;
    return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92;
  };
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047);
  const y = f(R * 0.2126 + G * 0.7152 + B * 0.0722);
  const z = f((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** Skin in a photo, light to deep (an RGB rule for lit skin, a chroma box for the rest). */
function isSkin(r, g, b) {
  const cb = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b;
  const box = cb >= 80 && cb <= 125 && cr >= 136 && cr <= 170;
  const lit = r > 95 && g > 40 && b > 20 && Math.max(r, g, b) - Math.min(r, g, b) > 15 && Math.abs(r - g) > 15 && r > g && r > b;
  return box && (lit || (r > g && g >= b && r > 45));
}

/**
 * What in the cut-out isn't the garment: skin (an arm or hand across it, the neck showing through a collar) and, on a
 * plain garment, anything far from its colour (a glass held in front of it, backdrop seen through the neckline). Those
 * are made see-through so the mirror and the fill put cloth there. Only patches that reach the cut-out's edge or a
 * hole in it go — a print in the middle of the garment stays — and nothing goes if it would take a third of it.
 */
function dropForeign(src, plain) {
  const { w, h, d } = src;
  const n = w * h;
  const L = new Float32Array(n);
  const A = new Float32Array(n);
  const B = new Float32Array(n);
  const skin = new Uint8Array(n);
  let solid = 0;
  let skinN = 0;
  const sample = [];
  for (let i = 0; i < n; i++) {
    if (d[i * 4 + 3] <= ALPHA) continue;
    solid++;
    const r = d[i * 4];
    const g = d[i * 4 + 1];
    const b = d[i * 4 + 2];
    [L[i], A[i], B[i]] = lab(r, g, b);
    if (isSkin(r, g, b)) {
      skin[i] = 1;
      skinN++;
    } else if (i % 3 === 0) sample.push(i);
  }
  if (solid < 64) return src;
  const cand = new Uint8Array(n);
  // A beige or tan garment is mostly "skin" by colour; then skin can't be told apart from it.
  const skinTone = skinN > solid * 0.3;
  if (!skinTone) for (let i = 0; i < n; i++) cand[i] = skin[i];
  if (plain && sample.length > 32) {
    const mL = median(sample.map((i) => L[i]));
    const mA = median(sample.map((i) => A[i]));
    const mB = median(sample.map((i) => B[i]));
    // Lightness counts for half: folds and the photo's own lighting change it across any fabric.
    const dist = (i) => Math.hypot(0.5 * (L[i] - mL), A[i] - mA, B[i] - mB);
    const lim = Math.max(22, 4 * median(sample.map(dist)));
    // The half see-through rim the cut-out leaves round a hand or glass is a blend of it and the cloth, so it is
    // further off than the cloth but not by as much.
    for (let i = 0; i < n; i++) {
      const a = d[i * 4 + 3];
      if (a > ALPHA && dist(i) > (a < 230 ? lim * 0.55 : lim) && !(skinTone && skin[i])) cand[i] = 1;
    }
    // The band a cut-out leaves along where it cut (round a glass, an arm, the backdrop) is a few pixels of what was
    // there blended with the cloth: judged against how much the cloth further in varies, lightness and all.
    const band = Math.max(3, Math.round(Math.max(w, h) * 0.014));
    const depth = new Uint8Array(n).fill(255);
    let front = [];
    for (let i = 0; i < n; i++) {
      if (d[i * 4 + 3] <= ALPHA) continue;
      const x = i % w;
      const open = (q) => q < 0 || q >= n || d[q * 4 + 3] <= ALPHA;
      if (x === 0 || x === w - 1 || open(i - 1) || open(i + 1) || open(i - w) || open(i + w)) {
        depth[i] = 1;
        front.push(i);
      }
    }
    for (let step = 2; step <= band && front.length; step++) {
      const next = [];
      for (const p of front) {
        const x = p % w;
        for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
          if (q < 0 || q >= n || depth[q] !== 255 || d[q * 4 + 3] <= ALPHA) continue;
          depth[q] = step;
          next.push(q);
        }
      }
      front = next;
    }
    const inner = sample.filter((i) => depth[i] === 255);
    if (inner.length > 32) {
      const iL = median(inner.map((i) => L[i]));
      const iA = median(inner.map((i) => A[i]));
      const iB = median(inner.map((i) => B[i]));
      const off = (i) => Math.hypot(L[i] - iL, A[i] - iA, B[i] - iB);
      const spread = inner.map(off).sort((p, q) => p - q)[Math.floor(inner.length * 0.9)];
      const limBand = Math.max(12, 1.5 * spread);
      for (let i = 0; i < n; i++) if (depth[i] <= band && off(i) > limBand && !(skinTone && skin[i])) cand[i] = 1;
    }
  }
  const label = new Int32Array(n).fill(-1);
  const stack = new Int32Array(n);
  const drop = new Uint8Array(n);
  let dropped = 0;
  const minSize = 3;
  for (let i = 0; i < n; i++) {
    if (!cand[i] || label[i] >= 0) continue;
    const members = [];
    let edge = false;
    let top = 0;
    stack[top++] = i;
    label[i] = i;
    while (top) {
      const p = stack[--top];
      members.push(p);
      const x = p % w;
      const y = (p / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q < 0) continue;
        if (d[q * 4 + 3] <= ALPHA) {
          edge = true;
          continue;
        }
        if (!cand[q] || label[q] >= 0) continue;
        label[q] = i;
        stack[top++] = q;
      }
    }
    if (!edge || members.length < minSize) continue;
    for (const p of members) drop[p] = 1;
    dropped += members.length;
  }
  if (dropped < minSize || dropped > solid * 0.33) return src;
  // Take a pixel more all round: the soft fringe of a hand or glass is a blend of it and the cloth.
  const grown = drop.slice();
  for (let i = 0; i < n; i++) {
    if (!drop[i]) continue;
    const x = i % w;
    if (x > 0) grown[i - 1] = 1;
    if (x < w - 1) grown[i + 1] = 1;
    if (i >= w) grown[i - w] = 1;
    if (i + w < n) grown[i + w] = 1;
  }
  const c = makeCanvas(w, h);
  const ctx = ctx2d(c);
  const img = ctx.createImageData(w, h);
  img.data.set(d);
  for (let i = 0; i < n; i++) if (grown[i]) img.data[i * 4 + 3] = 0;
  ctx.putImageData(img, 0, 0);
  return { ...src, c, d: img.data, dropped: dropped / solid };
}

/**
 * Whether a garment cut-out can be laid over the model: a strip of a garment cut off by the photo's edge, a cut-out in
 * pieces, one full of holes or a top photographed lopsided would stretch into blotches, so those give only their colour.
 */
function garmentUsable(src, mode) {
  const { w, h, d } = src;
  let solid = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > ALPHA) solid++;
  const fill = solid / (w * h);
  const aspect = h / w;
  if (src.broken || Math.max(w, h) < 64) return false;
  // Between the legs is open anyway, so trousers are judged above the crotch.
  if (mode === "legs") return aspect >= 0.7 && fill >= 0.3 && holeShare(src, 0.3) < 0.2;
  return aspect >= 0.55 && fill >= 0.4 && holeShare(src) < 0.18 && lopsided(src) < 0.4;
}

/** Share of each row's span (edge to edge of the item) that is see-through: holes punched by a bad cut-out. */
function holeShare({ w, h, d }, upTo = 1) {
  let span = 0;
  let hole = 0;
  for (let y = 0; y < Math.round(h * upTo); y++) {
    let L = -1;
    let R = -1;
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] <= ALPHA) continue;
      if (L < 0) L = x;
      R = x;
    }
    if (L < 0) continue;
    span += R - L + 1;
    for (let x = L; x <= R; x++) if (d[(y * w + x) * 4 + 3] <= ALPHA) hole++;
  }
  return span ? hole / span : 1;
}

function rowRuns({ w, h, d }) {
  const runs = new Array(h).fill(null);
  for (let y = 0; y < h; y++) {
    let L = -1;
    let R = -1;
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > ALPHA) {
        if (L < 0) L = x;
        R = x + 1;
      }
    }
    if (L >= 0) runs[y] = [L, R];
  }
  return runs;
}

function colRuns({ w, h, d }) {
  const runs = new Array(w).fill(null);
  for (let x = 0; x < w; x++) {
    let T = -1;
    let B = -1;
    for (let y = 0; y < h; y++) {
      if (d[(y * w + x) * 4 + 3] > ALPHA) {
        if (T < 0) T = y;
        B = y + 1;
      }
    }
    if (T >= 0) runs[x] = [T, B];
  }
  return runs;
}

/**
 * The garment's centre line: the centre most rows agree on. Rows the cut-out bit into lean towards the
 * intact side by however much was lost, so they scatter instead of outvoting the intact ones.
 */
function centreOf(runs, w) {
  const mids = runs.filter(Boolean).map(([L, R]) => (L + R) / 2);
  if (!mids.length) return w / 2;
  const bin = Math.max(2, w * 0.02);
  const n = Math.ceil(w / bin) + 1;
  const hist = new Float32Array(n);
  for (const m of mids) hist[Math.min(n - 1, Math.floor(m / bin))]++;
  let best = 0;
  let most = -1;
  for (let i = 0; i < n; i++) {
    const v = hist[i] + 0.5 * ((hist[i - 1] || 0) + (hist[i + 1] || 0));
    if (v > most) [best, most] = [i, v];
  }
  return median(mids.filter((m) => Math.abs(m / bin - (best + 0.5)) <= 1.5));
}

/** A top's centre line and half-width, from its lower rows (below the sleeves). */
function bodyOf(shape) {
  const { w, h } = shape;
  const runs = rowRuns(shape);
  const lower = runs.slice(Math.floor(h * 0.55), Math.floor(h * 0.95)).filter(Boolean);
  if (!lower.length) return null;
  const cx = centreOf(runs, w);
  const dL = median(lower.map(([L]) => cx - L));
  const dR = median(lower.map(([, R]) => R - cx));
  // A cut-out only ever loses cloth, so when the sides clearly disagree the wider one is the garment's width.
  const ref = Math.max(4, Math.abs(dL - dR) > 0.12 * Math.max(dL, dR) ? Math.max(dL, dR) : (dL + dR) / 2);
  return { runs, cx, ref };
}

/**
 * Share of a top's rows that reach much further one side of its centre line than the other: a photo of it worn at an
 * angle, held, twirled or bitten into by the cut-out. Stretched onto the model those rows smear.
 */
function lopsided(shape) {
  const body = bodyOf(shape);
  if (!body) return 1;
  const { runs, cx, ref } = body;
  const rows = runs.slice(Math.floor(shape.h * 0.15), Math.floor(shape.h * 0.95)).filter(Boolean);
  return rows.length ? rows.filter(([L, R]) => Math.abs(cx - L - (R - cx)) > 0.25 * ref).length / rows.length : 1;
}

/**
 * Each row stretched to the garment body's width at that height (sleeves sticking out are cut off). The rows are
 * measured on `shape` (the cut-out before anything was taken out of it), so a removed hand doesn't narrow its rows.
 */
function torso(src, shape = src) {
  const { h } = src;
  const body = bodyOf(shape);
  if (!body) return null;
  const { runs, cx, ref } = body;
  // A hanger, hood or collar band sits above the shoulders; the model's panel starts at the shoulder line.
  let top = 0;
  while (top < h * 0.4 && !(runs[top] && Math.max(cx - runs[top][0], runs[top][1] - cx) >= ref * 0.72)) top++;
  if (top >= h * 0.4) top = 0;
  const sh = h - top;
  const OW = 256;
  const OH = Math.round(Math.min(512, Math.max(192, (OW * sh) / (2 * ref))));
  const out = makeCanvas(OW, OH);
  const ctx = ctx2d(out);
  for (let r = 0; r < OH; r++) {
    const sy = Math.min(h - 1, top + Math.floor(((r + 0.5) / OH) * sh));
    const run = runs[sy];
    let half = run ? Math.max(cx - run[0], run[1] - cx) : ref;
    half = Math.min(half, ref * (1.06 + 0.12 * (1 - (sy - top) / sh)));
    ctx.drawImage(src.c, cx - half, sy, 2 * half, 1, 0, r, OW, 1);
  }
  return mirrorFill(out, OW / 2);
}

/**
 * Where the cut-out took a bite out of the garment (background removal eating into a sleeve or side),
 * the bitten side gets the matching pixels from the other side instead of a smear of nearby colour.
 */
function mirrorFill(c, axis) {
  const w = c.width;
  const h = c.height;
  const ctx = ctx2d(c);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const src = d.slice();
  const mirror = (x) => Math.floor(2 * axis - x - 0.5);
  const lum = (k) => 0.2126 * src[k] + 0.7152 * src[k + 1] + 0.0722 * src[k + 2];
  // How much brighter each side's own cloth is than the cloth opposite it, row by row: a photo lit from
  // one side would otherwise show the copied part as a darker or lighter patch.
  const own = new Float32Array(h * 2);
  const opp = new Float32Array(h * 2);
  const pairs = new Float32Array(h * 2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      const m = mirror(x);
      if (src[k + 3] <= ALPHA || m < 0 || m >= w) continue;
      const q = (y * w + m) * 4;
      if (src[q + 3] <= ALPHA) continue;
      const s = y * 2 + (x < axis ? 0 : 1);
      own[s] += lum(k);
      opp[s] += lum(q);
      pairs[s]++;
    }
  }
  const gain = new Float32Array(h * 2).fill(1);
  const R = Math.max(4, Math.round(h * 0.05));
  for (let y = 0; y < h; y++) {
    for (let side = 0; side < 2; side++) {
      let a = 0;
      let b = 0;
      let n = 0;
      for (let v = Math.max(0, y - R); v <= Math.min(h - 1, y + R); v++) {
        a += own[v * 2 + side];
        b += opp[v * 2 + side];
        n += pairs[v * 2 + side];
      }
      if (n >= 16 && b > 0) gain[y * 2 + side] = Math.min(1.3, Math.max(0.75, a / b));
    }
  }
  let gaps = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      if (src[k + 3] > ALPHA) continue;
      gaps++;
      const m = mirror(x);
      if (m < 0 || m >= w) continue;
      const q = (y * w + m) * 4;
      if (src[q + 3] <= ALPHA) continue;
      const g = gain[y * 2 + (x < axis ? 0 : 1)];
      for (let ch = 0; ch < 3; ch++) d[k + ch] = Math.min(255, src[q + ch] * g);
      d[k + 3] = src[q + 3];
    }
  }
  ctx.putImageData(img, 0, 0);
  c.own = src;
  c.gaps = gaps / (w * h);
  return c;
}

/** Trousers and shorts: the photo as it is, each leg mirrored onto the other where the cut-out lost part of it. */
function legs(src, shape = src) {
  const out = scaled(src);
  return mirrorFill(out, (centreOf(rowRuns(shape), shape.w) * out.width) / shape.w);
}

/**
 * A ~10 cm square of the fabric for the parts the photo isn't laid on (sleeves, collar, waistband) to
 * tile: off the placket, low enough to miss most chest pockets (on a thigh for trousers), wholly inside the photo's
 * own pixels (`alpha`, from before any gap was mirrored or filled), and the evenest of those so it skips
 * folds and arm gaps.
 */
function patchOf(c, mode, alpha) {
  const { width: w, height: h } = c;
  // A shirt's front spans ~50 cm side seam to side seam; a pair of trousers ~45 cm across both legs.
  const span = mode === "legs" ? 0.45 : 0.5;
  const share = mode === "legs" ? 0.26 : 0.2;
  const s = Math.max(8, Math.round(w * share));
  const range = (a, b, step) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);
  const half = mode === "legs" ? 0.44 : 0.47;
  const xs = [...range(0.03, half - share, 0.02), ...range(1 - half, 0.97 - share, 0.02)].map((f) => Math.round(f * w));
  const ys = range(mode === "legs" ? 0.15 : 0.25, 0.65, 0.05).map((f) => Math.round(f * h)).filter((y) => y + s <= h);
  const d = ctx2d(c).getImageData(0, 0, w, h).data;
  let whole = 0;
  let count = 0;
  for (let k = 0; k < d.length; k += 4) {
    if (alpha[k + 3] <= ALPHA) continue;
    whole += 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
    count++;
  }
  whole /= count || 1;
  const G = 4;
  const cell = s / G;
  let best = null;
  for (const y of ys) {
    for (const x of xs) {
      if (x + s > w) continue;
      let solid = 0;
      const means = [];
      for (let gy = 0; gy < G; gy++) {
        for (let gx = 0; gx < G; gx++) {
          let sum = 0;
          let n = 0;
          for (let py = Math.floor(y + gy * cell); py < y + (gy + 1) * cell; py++) {
            for (let px = Math.floor(x + gx * cell); px < x + (gx + 1) * cell; px++) {
              const k = (py * w + px) * 4;
              sum += 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
              n++;
              if (alpha[k + 3] > ALPHA) solid++;
            }
          }
          means.push(sum / (n || 1));
        }
      }
      const avg = means.reduce((a, v) => a + v, 0) / means.length;
      const spread = Math.sqrt(means.reduce((a, v) => a + (v - avg) ** 2, 0) / means.length);
      // Evenness first, then a tone like the garment's overall one (not a patch in the photo's shadow).
      const score = spread + 0.35 * Math.abs(avg - whole) + (solid < s * s * 0.95 ? 1000 : 0);
      if (!best || score < best.score) best = { x, y, score, uneven: spread / Math.max(8, avg) };
    }
  }
  if (!best || best.score >= 1000) return null;
  const out = makeCanvas(64, 64);
  ctx2d(out).drawImage(c, best.x, best.y, s, s, 0, 0, 64, 64);
  out.tile = span * share;
  out.uneven = best.uneven;
  out.weave = weaveOf(out);
  return out;
}

/** How strong a patch's fine texture (rib, knit, weave) is next to its overall tone: lightness off a 3×3 blur, over the mean. */
function weaveOf(c) {
  const { width: w, height: h } = c;
  const d = ctx2d(c).getImageData(0, 0, w, h).data;
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
  let mean = 0;
  let sq = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let b = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) b += L[(y + oy) * w + x + ox];
      const v = L[y * w + x] - b / 9;
      sq += v * v;
      mean += L[y * w + x];
      n++;
    }
  }
  return Math.sqrt(sq / n) / Math.max(8, mean / n);
}

function scaled(src, flip = false) {
  const k = Math.min(1, 320 / Math.max(src.w, src.h));
  const out = makeCanvas(Math.max(8, Math.round(src.w * k)), Math.max(8, Math.round(src.h * k)));
  const ctx = ctx2d(out);
  if (flip) {
    ctx.translate(out.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(src.c, 0, 0, out.width, out.height);
  return out;
}

/**
 * Each column of the shoe stretched to run top to bottom of the image (the fringe trimmed off every
 * edge), so the model's own outline, column for column, only ever picks up the shoe.
 */
function fitColumns(src, flip) {
  const cols = colRuns(src);
  const good = (r) => r && r[1] - r[0] > 3;
  const xs = cols.map((r, x) => (good(r) ? x : -1)).filter((x) => x >= 0);
  if (xs.length < 12) return null;
  // The ends of the shoe are where the background bleeds in most, and the model's whole heel and toe take that one column.
  const trim = Math.max(2, Math.round(xs.length * 0.035));
  const L = xs[0] + trim;
  const R = xs[xs.length - 1] - trim;
  const OW = 320;
  const OH = 160;
  const out = makeCanvas(OW, OH);
  const ctx = ctx2d(out);
  let run = cols[xs[0]];
  for (let c = 0; c < OW; c++) {
    const f = (c + 0.5) / OW;
    const x = Math.round(L + (flip ? 1 - f : f) * (R - L));
    if (good(cols[x])) run = cols[x];
    const inset = Math.min(3, (run[1] - run[0]) * 0.05);
    ctx.drawImage(src.c, x, run[0] + inset, 1, run[1] - run[0] - 2 * inset, c, 0, 1, OH);
  }
  return out;
}

/**
 * Side view with the toe on the right: the heel end of a shoe is the taller one. A cut-out with holes
 * punched through the shoe, a tiny crop or a front-on view is only good for its colour.
 */
function shoe(whole) {
  const piece = mainPiece(whole, true);
  const src = straighten(piece);
  const cols = colRuns(src);
  const n = cols.length;
  const height = (a, b) => {
    const list = cols.slice(a, b).filter(Boolean);
    return list.length ? list.reduce((s, [T, B]) => s + (B - T), 0) / list.length : 0;
  };
  const left = height(0, Math.floor(n * 0.3));
  const right = height(Math.ceil(n * 0.7), n);
  const fit = fitColumns(src, right > left);
  const out = fit || scaled(src, right > left);
  out.usable = Boolean(fit) && !piece.broken && holeShare(src) < 0.1 && Math.max(src.w, src.h) >= 96 && src.w >= src.h * 0.8;
  return out;
}

/** The dial: the widest part of the watch along its strap (or the middle of a face-on shot). */
function dial(src) {
  const { w, h } = src;
  const vertical = h >= w;
  const runs = vertical ? rowRuns(src) : colRuns(src);
  const size = runs.map((r) => (r ? r[1] - r[0] : 0));
  const n = size.length;
  const sm = size.map((_, i) => {
    let s = 0;
    let c = 0;
    for (let k = Math.max(0, i - 3); k <= Math.min(n - 1, i + 3); k++) {
      s += size[k];
      c++;
    }
    return s / c;
  });
  let cx = w / 2;
  let cy = h / 2;
  let r = Math.min(w, h) * 0.4;
  if (Math.max(w, h) > Math.min(w, h) * 1.25) {
    let best = Math.floor(n * 0.15);
    for (let i = best; i < Math.ceil(n * 0.85); i++) if (sm[i] > sm[best]) best = i;
    const run = runs[best];
    if (run && sm[best] > 6) {
      r = sm[best] * 0.5 * 0.8;
      if (vertical) {
        cy = best;
        cx = (run[0] + run[1]) / 2;
      } else {
        cx = best;
        cy = (run[0] + run[1]) / 2;
      }
    }
  }
  const out = makeCanvas(256, 256);
  ctx2d(out).drawImage(src.c, cx - r, cy - r, 2 * r, 2 * r, 0, 0, 256, 256);
  // A round case leaves see-through corners, so a photo that fills its whole frame is a close-up cropped
  // inside the dial. And a dial the cut-out left half see-through would only show the fill behind it.
  let solid = 0;
  for (let i = 3; i < src.d.length; i += 4) if (src.d[i] > ALPHA) solid++;
  let inDial = 0;
  let opaque = 0;
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(h, cy + r); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(w, cx + r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      inDial++;
      if (src.d[(y * w + x) * 4 + 3] > 200) opaque++;
    }
  }
  out.usable = solid / (w * h) < 0.9 && opaque >= inDial * 0.75;
  return out;
}

/**
 * Fills see-through pixels with the colour around them and, for plain fabric, evens out the photo's
 * lighting (a shadowed side or flash hot-spot) so the model's own lighting does the shading.
 */
function finish(c, flatten) {
  const w = c.width;
  const h = c.height;
  const ctx = ctx2d(c);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const G = 16;
  const gw = Math.ceil(w / G);
  const gh = Math.ceil(h / G);
  const sum = new Float32Array(gw * gh * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      const a = d[k + 3] / 255;
      if (a < 0.05) continue;
      const q = (Math.floor(y / G) * gw + Math.floor(x / G)) * 4;
      sum[q] += d[k] * a;
      sum[q + 1] += d[k + 1] * a;
      sum[q + 2] += d[k + 2] * a;
      sum[q + 3] += a;
    }
  }
  const col = new Float32Array(gw * gh * 3);
  let has = new Uint8Array(gw * gh);
  let filled = 0;
  for (let q = 0; q < gw * gh; q++) {
    if (sum[q * 4 + 3] < G * G * 0.15) continue;
    for (let ch = 0; ch < 3; ch++) col[q * 3 + ch] = sum[q * 4 + ch] / sum[q * 4 + 3];
    has[q] = 1;
    filled++;
  }
  if (!filled) return null;
  const own = has.slice();
  for (let pass = 0; filled < gw * gh && pass < gw + gh; pass++) {
    const next = has.slice();
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const q = gy * gw + gx;
        if (has[q]) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const X = gx + ox;
            const Y = gy + oy;
            if (X < 0 || Y < 0 || X >= gw || Y >= gh || !has[Y * gw + X]) continue;
            const p = (Y * gw + X) * 3;
            r += col[p];
            g += col[p + 1];
            b += col[p + 2];
            n++;
          }
        }
        if (!n) continue;
        col[q * 3] = r / n;
        col[q * 3 + 1] = g / n;
        col[q * 3 + 2] = b / n;
        next[q] = 1;
        filled++;
      }
    }
    has = next;
  }
  const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  let mean = 0;
  let mn = 0;
  const L = new Float32Array(gw * gh);
  for (let q = 0; q < gw * gh; q++) {
    let s = 0;
    let n = 0;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const X = (q % gw) + ox;
        const Y = Math.floor(q / gw) + oy;
        if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue;
        const p = (Y * gw + X) * 3;
        s += lum(col[p], col[p + 1], col[p + 2]);
        n++;
      }
    }
    L[q] = s / n;
    if (own[q]) {
      mean += lum(col[q * 3], col[q * 3 + 1], col[q * 3 + 2]);
      mn++;
    }
  }
  mean /= mn || 1;
  const avg = [0, 0, 0];
  for (let q = 0; q < gw * gh; q++) {
    if (!own[q]) continue;
    for (let ch = 0; ch < 3; ch++) avg[ch] += col[q * 3 + ch] / mn;
  }
  if (flatten) {
    const f = mean / Math.max(8, lum(...avg));
    for (let ch = 0; ch < 3; ch++) avg[ch] = Math.min(255, avg[ch] * Math.min(1.45, Math.max(0.7, f ** 0.6)));
  }
  c.meanHex = `#${avg.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  const cell = (fx, fy) => {
    const X = Math.min(gw - 1, Math.max(0, fx));
    const Y = Math.min(gh - 1, Math.max(0, fy));
    return Y * gw + X;
  };
  for (let y = 0; y < h; y++) {
    const fy = y / G - 0.5;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = x / G - 0.5;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const q00 = cell(x0, y0);
      const q10 = cell(x0 + 1, y0);
      const q01 = cell(x0, y0 + 1);
      const q11 = cell(x0 + 1, y0 + 1);
      const wts = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
      const qs = [q00, q10, q01, q11];
      let br = 0;
      let bg = 0;
      let bb = 0;
      let bl = 0;
      for (let i = 0; i < 4; i++) {
        br += col[qs[i] * 3] * wts[i];
        bg += col[qs[i] * 3 + 1] * wts[i];
        bb += col[qs[i] * 3 + 2] * wts[i];
        bl += L[qs[i]] * wts[i];
      }
      const k = (y * w + x) * 4;
      const a = d[k + 3] / 255;
      const f = flatten ? Math.min(1.45, Math.max(0.7, (mean / Math.max(8, bl)) ** 0.6)) : 1;
      d[k] = Math.min(255, (d[k] * a + br * (1 - a)) * f);
      d[k + 1] = Math.min(255, (d[k + 1] * a + bg * (1 - a)) * f);
      d[k + 2] = Math.min(255, (d[k + 2] * a + bb * (1 - a)) * f);
      d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function prepare(img, mode, flatten) {
  const src = readImage(img);
  if (!src) return null;
  if (mode === "shoe") return finish(shoe(src), flatten);
  const piece = mainPiece(src);
  if (mode === "dial") {
    return finish(dial(straighten(piece, true)), flatten);
  }
  const clean = dropForeign(piece, flatten);
  const out = mode === "torso" ? torso(clean, piece) : legs(clean, piece);
  if (!out) return null;
  out.usable = garmentUsable(piece, mode);
  const alpha = out.own || ctx2d(out).getImageData(0, 0, out.width, out.height).data;
  delete out.own;
  const done = finish(out, flatten);
  if (done?.usable) done.patch = patchOf(done, mode, alpha);
  return done;
}

const keyOf = (url, mode, flatten) => `${mode}:${flatten ? 1 : 0}:${url}`;

/** Loads and prepares a photo once; resolves to a canvas (or null if it can't be used). */
export function preparePhoto(url, mode, { flatten = false } = {}) {
  if (!url || !mode) return Promise.resolve(null);
  const key = keyOf(url, mode, flatten);
  if (!jobs.has(key)) {
    jobs.set(key, loadSwatch(url).then((img) => {
      let out = null;
      try {
        out = img ? prepare(img, mode, flatten) : null;
      } catch (e) {
        // A photo served without CORS headers can't be read back; the model falls back to the item's colour.
        console.warn("[model] couldn't use the item photo", e);
      }
      ready.set(key, out);
      return out;
    }));
  }
  return jobs.get(key);
}

const usable = (c) => Boolean(c && c.usable !== false);
export const photoReady = (url, mode, flatten = false) => Boolean(url && mode && usable(ready.get(keyOf(url, mode, flatten))));
/** Average colour of the prepared photo, so the parts that don't carry it (sleeves, collars) match. */
export const photoMean = (url, mode, flatten = false) => (url && mode && ready.get(keyOf(url, mode, flatten))?.meanHex) || null;
/** A small square of the item's fabric from the prepared photo, for patterned parts the photo isn't laid on. */
export const photoPatch = (url, mode, flatten = false) => (url && mode && ready.get(keyOf(url, mode, flatten))?.patch) || null;

/** The prepared photo as a texture, or null until preparePhoto has finished (outfitReady waits for it). */
export function photoTexture(url, mode, { flatten = false, channel = 1 } = {}) {
  const key = keyOf(url, mode, flatten);
  const c = ready.get(key);
  if (!usable(c)) return null;
  const tk = `${key}:${channel}`;
  if (!textures.has(tk)) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.channel = channel;
    t.anisotropy = 4;
    textures.set(tk, t);
  }
  return textures.get(tk);
}

// ─── Projection onto the model ────────────────────────────────────────────────

function eachPos(geo, fn) {
  const p = geo.attributes.position.array;
  for (let k = 0; k < p.length; k += 3) fn(p[k], p[k + 1], p[k + 2], k / 3);
}

function bounds(geos) {
  const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const g of geos) {
    eachPos(g, (x, y, z) => {
      if (x < b.x0) b.x0 = x;
      if (x > b.x1) b.x1 = x;
      if (y < b.y0) b.y0 = y;
      if (y > b.y1) b.y1 = y;
      if (z < b.z0) b.z0 = z;
      if (z > b.z1) b.z1 = z;
    });
  }
  return b;
}

/** Half-width of the garment at each height, so photo rows line up side seam to side seam. */
function widthProfile(geos, b, bins = 48) {
  const hw = new Float32Array(bins);
  const span = b.y1 - b.y0 || 1;
  for (const g of geos) {
    eachPos(g, (x, y) => {
      const i = Math.min(bins - 1, Math.max(0, Math.floor(((y - b.y0) / span) * bins)));
      hw[i] = Math.max(hw[i], Math.abs(x));
    });
  }
  for (let i = 0; i < bins; i++) if (!hw[i]) hw[i] = hw[i - 1] || hw.find((v) => v) || 0.1;
  const sm = hw.map((_, i) => (hw[Math.max(0, i - 1)] + 2 * hw[i] + hw[Math.min(bins - 1, i + 1)]) / 4);
  return (y) => {
    const f = Math.min(bins - 1, Math.max(0, ((y - b.y0) / span) * bins - 0.5));
    const i = Math.floor(f);
    const t = f - i;
    return sm[i] * (1 - t) + sm[Math.min(bins - 1, i + 1)] * t || 0.1;
  };
}

/** Lowest and highest point of the shoe at each point along its length, so a photo column spans the model's column. */
function heightProfile(geos, b, bins = 40) {
  const lo = new Float32Array(bins).fill(Infinity);
  const hi = new Float32Array(bins).fill(-Infinity);
  const span = b.z1 - b.z0 || 1;
  const bin = (z) => Math.min(bins - 1, Math.max(0, Math.floor(((z - b.z0) / span) * bins)));
  for (const g of geos) {
    eachPos(g, (x, y, z) => {
      const i = bin(z);
      lo[i] = Math.min(lo[i], y);
      hi[i] = Math.max(hi[i], y);
    });
  }
  for (let i = 0; i < bins; i++) {
    if (Number.isFinite(lo[i])) continue;
    const j = [...Array(bins).keys()].sort((p, q) => Math.abs(p - i) - Math.abs(q - i)).find((k) => Number.isFinite(lo[k]));
    lo[i] = j === undefined ? b.y0 : lo[j];
    hi[i] = j === undefined ? b.y1 : hi[j];
  }
  const sm = (a) => a.map((_, i) => (a[Math.max(0, i - 1)] + 2 * a[i] + a[Math.min(bins - 1, i + 1)]) / 4);
  const L = sm(lo);
  const H = sm(hi);
  return (z, y) => {
    const f = Math.min(bins - 1, Math.max(0, ((z - b.z0) / span) * bins - 0.5));
    const i = Math.floor(f);
    const t = f - i;
    const j = Math.min(bins - 1, i + 1);
    const l = L[i] * (1 - t) + L[j] * t;
    const h = H[i] * (1 - t) + H[j] * t;
    return (y - l) / (h - l || 1);
  };
}

/** Splits a geometry into the triangles facing forward and the ones facing back. */
function splitFacing(geo) {
  const idx = geo.index.array;
  const n = geo.attributes.normal.array;
  const front = [];
  const back = [];
  for (let t = 0; t < idx.length; t += 3) {
    const nz = n[idx[t] * 3 + 2] + n[idx[t + 1] * 3 + 2] + n[idx[t + 2] * 3 + 2];
    (nz >= 0 ? front : back).push(idx[t], idx[t + 1], idx[t + 2]);
  }
  const make = (list) => {
    if (!list.length) return null;
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(geo.attributes)) g.setAttribute(name, attr);
    g.setIndex(list);
    return g;
  };
  return [make(front), make(back)];
}

/**
 * Writes photo coordinates (uv1) onto an item's parts tagged `photo` and marks them with `photoSide`.
 * With `plainBack`, the back of the garment is split off so a chest print isn't mirrored onto it.
 */
export function projectPhoto(parts, mode, { plainBack = false } = {}) {
  const tagged = parts.filter((p) => p.photo && p.geo?.attributes?.position && p.geo.index);
  if (!tagged.length) return parts;
  const sideOf = (p) => {
    const b = bounds([p.geo]);
    return b.x0 + b.x1 >= 0 ? 1 : -1;
  };
  const groups = mode === "shoe" ? [1, -1].map((s) => tagged.filter((p) => sideOf(p) === s)) : [tagged];
  for (const group of groups) {
    if (!group.length) continue;
    const geos = group.map((p) => p.geo);
    const b = bounds(geos);
    const hw = mode === "torso" ? widthProfile(geos, b) : null;
    const column = mode === "shoe" ? heightProfile(geos, b) : null;
    const vy = (y) => (y - b.y0) / (b.y1 - b.y0 || 1);
    for (const g of geos) {
      const uv = new Float32Array(g.attributes.position.count * 2);
      eachPos(g, (x, y, z, i) => {
        let u;
        if (mode === "torso") u = 0.5 + 0.5 * (x / hw(y));
        else if (mode === "shoe") u = (z - b.z0) / (b.z1 - b.z0 || 1);
        else u = (x - b.x0) / (b.x1 - b.x0 || 1);
        uv[i * 2] = Math.min(1, Math.max(0, u));
        uv[i * 2 + 1] = Math.min(1, Math.max(0, column ? column(z, y) : vy(y)));
      });
      g.setAttribute("uv1", new THREE.BufferAttribute(uv, 2));
    }
  }
  const out = [];
  for (const p of parts) {
    if (!tagged.includes(p)) out.push(p);
    else if (!plainBack) out.push({ ...p, photoSide: "front" });
    else {
      const [front, back] = splitFacing(p.geo);
      if (front) out.push({ ...p, geo: front, photoSide: "front" });
      if (back) out.push({ ...p, geo: back, photoSide: "back" });
    }
  }
  return out;
}
