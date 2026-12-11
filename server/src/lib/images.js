import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { v2 as cloudinary } from "cloudinary";
import { config } from "../config.js";
import { db, dbInfo, newId } from "../db/index.js";
import { deltaE, nearestColorName, rgbToHex, rgbToLab, normalizeColorName } from "../../../shared/colors.js";
import { SUBS, autoName, subMeta, defaultsForSub, seasonsFor, PERFUME_FAMILIES } from "../../../shared/taxonomy.js";
import { geminiEnabled, geminiJson } from "./gemini.js";
import { blankPerfume, perfumeFromDetection } from "./perfume.js";

if (config.cloudinaryEnabled) {
  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
  });
}

// Free hosts wipe their disk on every restart or deploy, so with MongoDB (and no Cloudinary) photos live in the database.
const inDatabase = () => !config.cloudinaryEnabled && dbInfo().kind === "mongo";

/** Normalise an image (EXIF rotation, max 1000px, webp — transparency kept) and store it on Cloudinary, in MongoDB or on disk. */
export async function storeImage(buffer, folder = "wardrobe", { keepSize = false } = {}) {
  const processed = keepSize
    ? buffer
    : await sharp(buffer, { failOn: "none" }).rotate().resize(1000, 1000, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();

  if (config.cloudinaryEnabled) {
    const url = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({ folder: `stylesync/${folder}`, resource_type: "image" }, (err, result) =>
        err ? reject(err) : resolve(result.secure_url),
      );
      stream.end(processed);
    });
    return { url, buffer: processed, mimeType: "image/webp" };
  }

  const filename = `${folder}-${newId()}.webp`;
  if (inDatabase()) await db.images.insertOne({ _id: filename, data: processed, mimeType: "image/webp", bytes: processed.length });
  else await fs.writeFile(path.join(config.uploadsDir, filename), processed);
  return { url: `/uploads/${filename}`, buffer: processed, mimeType: "image/webp" };
}

/** A photo kept in MongoDB, by its file name. */
export async function storedImage(file) {
  if (dbInfo().kind !== "mongo") return null;
  const doc = await db.images.findOne({ _id: path.basename(String(file)) });
  if (!doc?.data) return null;
  const bytes = doc.data instanceof Uint8Array ? doc.data : doc.data.buffer;
  return { buffer: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), mimeType: doc.mimeType || "image/webp" };
}

export async function readImage(url) {
  if (!url) return null;
  if (url.startsWith("/uploads/")) {
    const kept = await storedImage(url);
    if (kept) return kept;
    const file = path.join(config.uploadsDir, path.basename(url));
    return { buffer: await fs.readFile(file), mimeType: "image/webp" };
  }
  if (url.startsWith("data:")) {
    const [meta, data] = url.split(",");
    return { buffer: Buffer.from(data, "base64"), mimeType: meta.slice(5).split(";")[0] };
  }
  const res = await fetch(url, { headers: { "User-Agent": "StyleSync/2.0" }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`Could not download image (${res.status})`);
  return { buffer: Buffer.from(await res.arrayBuffer()), mimeType: res.headers.get("content-type") || "image/jpeg" };
}

export async function deleteStoredImage(url) {
  if (!url?.startsWith("/uploads/")) return;
  const file = path.basename(url);
  await fs.rm(path.join(config.uploadsDir, file), { force: true });
  if (dbInfo().kind === "mongo") await db.images.deleteOne({ _id: file });
}

// ─── Colour extraction (works fully offline) ───────────────────────────────────

function kmeans(points, weights, k, iterations = 12) {
  if (points.length <= k) return points.map((p, i) => ({ center: p, weight: weights[i] }));
  const centers = [points[0]];
  while (centers.length < k) {
    let bestIdx = 0;
    let bestD = -1;
    for (let i = 0; i < points.length; i += 3) {
      const d = Math.min(...centers.map((c) => deltaE(c, points[i])));
      if (d > bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    centers.push(points[bestIdx]);
  }
  let assign = new Array(points.length).fill(0);
  for (let it = 0; it < iterations; it++) {
    assign = points.map((p) => {
      let best = 0;
      let bd = Infinity;
      centers.forEach((c, ci) => {
        const d = deltaE(c, p);
        if (d < bd) {
          bd = d;
          best = ci;
        }
      });
      return best;
    });
    for (let ci = 0; ci < k; ci++) {
      let w = 0;
      const sum = [0, 0, 0];
      points.forEach((p, i) => {
        if (assign[i] !== ci) return;
        w += weights[i];
        sum[0] += p[0] * weights[i];
        sum[1] += p[1] * weights[i];
        sum[2] += p[2] * weights[i];
      });
      if (w > 0) centers[ci] = sum.map((s) => s / w);
    }
  }
  return centers.map((center, ci) => ({
    center,
    weight: weights.reduce((acc, w, i) => acc + (assign[i] === ci ? w : 0), 0),
  }));
}

const METAL_COLORS = ["silver", "rose gold", "gunmetal"];

export async function extractColors(buffer, max = 3, { exclude } = {}) {
  const size = 56;
  const { data, info } = await sharp(buffer, { failOn: "none" })
    .rotate()
    .resize(size, size, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const px = [];
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 4;
      px.push({ x, y, rgb: [data[i], data[i + 1], data[i + 2]], a: data[i + 3] });
    }
  }

  const border = px.filter((p) => p.a > 128 && (p.x < 3 || p.y < 3 || p.x >= info.width - 3 || p.y >= info.height - 3));
  const median = (arr) => arr.sort((a, b) => a - b)[Math.floor(arr.length / 2)];
  const bgRgb = border.length ? [0, 1, 2].map((c) => median(border.map((p) => p.rgb[c]))) : null;
  const bgLab = bgRgb ? rgbToLab(bgRgb) : null;
  const bgUniform = bgLab ? border.filter((p) => deltaE(rgbToLab(p.rgb), bgLab) < 14).length / border.length > 0.6 : false;

  const cx = info.width / 2;
  const cy = info.height / 2;
  const maxDist = Math.hypot(cx, cy);
  const points = [];
  const weights = [];
  for (const p of px) {
    if (p.a < 128) continue;
    const lab = rgbToLab(p.rgb);
    if (bgUniform && deltaE(lab, bgLab) < 16) continue;
    points.push(lab);
    weights.push(1 - (Math.hypot(p.x - cx, p.y - cy) / maxDist) * 0.6);
  }
  if (points.length < 40) {
    // Product on a plain background with little contrast — fall back to the centre crop.
    px.filter((p) => Math.abs(p.x - cx) < size / 4 && Math.abs(p.y - cy) < size / 4).forEach((p) => {
      points.push(rgbToLab(p.rgb));
      weights.push(1);
    });
  }

  const clusters = kmeans(points, weights, 4).sort((a, b) => b.weight - a.weight);
  const total = clusters.reduce((a, c) => a + c.weight, 0) || 1;
  const out = [];
  for (const c of clusters) {
    const rgb = labToRgb(c.center);
    const [L, a, b] = c.center;
    const chroma = Math.hypot(a, b);
    // White fabric photographed indoors reads as pale grey/blue — treat bright, low-chroma clusters as white.
    const name = L > 84 && chroma < 10 ? (b > 5 ? "off-white" : "white") : nearestColorName(rgb, exclude);
    const share = c.weight / total;
    const existing = out.find((o) => o.name === name);
    if (existing) existing.share += share;
    else out.push({ name, hex: rgbToHex(rgb), share });
  }
  return out
    .sort((a, b) => b.share - a.share)
    .filter((c, i) => i === 0 || c.share >= 0.14)
    .slice(0, max)
    .map((c) => ({ ...c, share: Math.round(c.share * 100) / 100 }));
}

function labToRgb([L, a, b]) {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const inv = (t) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  const X = inv(fx) * 0.95047;
  const Y = inv(fy);
  const Z = inv(fz) * 1.08883;
  const lin = [
    X * 3.2404542 - Y * 1.5371385 - Z * 0.4985314,
    -X * 0.969266 + Y * 1.8760108 + Z * 0.041556,
    X * 0.0556434 - Y * 0.2040259 + Z * 1.0572252,
  ];
  return lin.map((c) => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
    return Math.round(Math.max(0, Math.min(1, v)) * 255);
  });
}

// ─── Category heuristics from file names ───────────────────────────────────────

const KEYWORDS = [
  [/perfume|parfum|\bedp\b|fragrance|scent/, "eau de parfum"],
  [/\bedt\b|toilette/, "eau de toilette"],
  [/cologne/, "cologne"],
  [/attar|ittar/, "attar"],
  [/smart ?watch|apple ?watch|galaxy ?watch|fitbit/, "smartwatch"],
  [/chrono/, "chronograph"],
  [/diver|submariner/, "diver watch"],
  [/watch|casio|titan|fossil|timex/, "dress watch"],
  [/graphic/, "graphic tee"],
  [/t-?shirt|\btee\b/, "t-shirt"],
  [/polo/, "polo"],
  [/hoodie/, "hoodie"],
  [/sweatshirt/, "sweatshirt"],
  [/turtle ?neck/, "turtleneck"],
  [/sweater|pullover|jumper/, "sweater"],
  [/kurti/, "kurti"],
  [/kurta/, "kurta"],
  [/blouse/, "blouse"],
  [/linen/, "linen shirt"],
  [/shirt/, "shirt"],
  [/jeans|denim pant/, "jeans"],
  [/chino/, "chinos"],
  [/jogger|track ?pant/, "joggers"],
  [/cargo/, "cargo pants"],
  [/trouser|pant|slacks/, "trousers"],
  [/shorts/, "shorts"],
  [/skirt/, "skirt"],
  [/legging/, "leggings"],
  [/saree|sari/, "saree"],
  [/lehenga/, "lehenga"],
  [/sherwani/, "sherwani"],
  [/jumpsuit/, "jumpsuit"],
  [/dress|gown|frock/, "dress"],
  [/blazer|suit jacket/, "blazer"],
  [/trench/, "trench coat"],
  [/puffer|parka/, "puffer jacket"],
  [/bomber/, "bomber jacket"],
  [/leather jacket/, "leather jacket"],
  [/denim jacket/, "denim jacket"],
  [/cardigan/, "cardigan"],
  [/coat/, "coat"],
  [/jacket/, "jacket"],
  [/sneaker|trainer|nike|adidas|puma/, "sneakers"],
  [/running|sports shoe/, "sports shoes"],
  [/loafer/, "loafers"],
  [/oxford|derby|formal shoe|brogue/, "formal shoes"],
  [/boot/, "boots"],
  [/heel|stiletto/, "heels"],
  [/sandal|slide|chappal/, "sandals"],
  [/jutti|mojari/, "juttis"],
  [/shoe/, "sneakers"],
  [/sunglass|shades/, "sunglasses"],
  [/backpack/, "backpack"],
  [/handbag|purse/, "handbag"],
  [/tote/, "tote bag"],
  [/belt/, "belt"],
  [/\bcap\b|hat/, "cap"],
  [/scarf|stole|dupatta/, "scarf"],
];

export function guessSubFromName(filename) {
  const name = String(filename || "").toLowerCase().replace(/[_.]+/g, " ");
  for (const [re, sub] of KEYWORDS) if (re.test(name)) return sub;
  return null;
}

// ─── Photo analysis: Gemini finds each piece, sharp crops it out ───────────────

const SUB_LIST = Object.keys(SUBS);
const MAX_PIECES = 6;
// Types nearly always worn by women, or by men. For the other they're rarely the right guess.
const WORN_BY = {
  female: ["blouse", "crop top", "kurti", "skirt", "midi skirt", "leggings", "palazzo", "dress", "maxi dress", "bodycon dress", "saree", "lehenga", "heels", "flats", "handbag", "earrings"],
  male: ["sherwani", "nehru jacket"],
};

function detectionPrompt(gender) {
  const other = gender === "male" ? "female" : gender === "female" ? "male" : null;
  const wearer = other ? `\nThe clothes belong to a ${gender === "male" ? "man" : "woman"}: only use ${JSON.stringify(WORN_BY[other])} when you are certain.` : "";
  return `You catalogue clothes for a digital wardrobe app. List every separate item in this photo that someone could own and wear: garments, footwear, watches, perfumes, bags, belts, caps, scarves and sunglasses.
- A person wearing an outfit: list each piece you can clearly see (top, bottom, layer, shoes, watch…). Skip pieces that are mostly hidden or cut off by the frame. A pair of shoes is one item.
- Products laid out, folded or hanging: list each product.
- At most ${MAX_PIECES} items, largest first.${wearer}
Return STRICT JSON:
{"items": [{
  "sub": one of ${JSON.stringify(SUB_LIST)},
  "box_2d": [ymin, xmin, ymax, xmax] around this item only, integers from 0 to 1000,
  "color": array of 1-3 simple fashion colour words for this item only (ignore the background and skin), most dominant first,
  "pattern": "solid"|"striped"|"checked"|"printed"|"graphic"|"floral"|"denim"|"embroidered",
  "fit": "slim"|"regular"|"relaxed"|"oversized",
  "style": array of up to 3 of ["casual","smart-casual","formal","office","streetwear","minimalist","sporty","party","ethnic","festive","boho","vintage"],
  "brand": brand if clearly visible else "",
  "watch": only for watches: { "strap": "leather"|"metal"|"rubber"|"fabric"|"silicone", "metal": "silver"|"gold"|"rose gold"|"black"|"gunmetal", "strapColor": colour word, "dial": colour word },
  "perfume": only for perfumes/fragrances: { "brand": brand as printed on the bottle or box else "", "name": fragrance name as printed (with EDT/EDP if shown) else "", "top": array of top notes, "heart": array of heart notes, "base": array of base notes (notes only if you recognise this exact fragrance, else empty arrays), "family": one of ${JSON.stringify(PERFUME_FAMILIES.map((f) => f.id))}, "intensity": "light"|"moderate"|"strong" }
}]}`;
}

function cleanBox(raw) {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  let v = raw.map(Number);
  if (!v.every(Number.isFinite)) return null;
  if (Math.max(...v) <= 1.5) v = v.map((n) => n * 1000);
  v = v.map((n) => Math.max(0, Math.min(1000, n)));
  const [y0, y1] = v[0] <= v[2] ? [v[0], v[2]] : [v[2], v[0]];
  const [x0, x1] = v[1] <= v[3] ? [v[1], v[3]] : [v[3], v[1]];
  if (y1 - y0 < 25 || x1 - x0 < 25) return null;
  return { y0, x0, y1, x1 };
}

const boxArea = (b) => ((b.y1 - b.y0) * (b.x1 - b.x0)) / 1e6;
const union = (a, b) => ({ y0: Math.min(a.y0, b.y0), x0: Math.min(a.x0, b.x0), y1: Math.max(a.y1, b.y1), x1: Math.max(a.x1, b.x1) });
function overlap(a, b) {
  const h = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  const w = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
  return (h * w) / 1e6 / Math.min(boxArea(a), boxArea(b));
}

/** Side by side and similar in height, like the two shoes of a pair. */
function sideBySide(a, b) {
  const shared = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  const gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
  return shared > 0.4 * Math.min(a.y1 - a.y0, b.y1 - b.y0) && gap < 3 * Math.max(a.x1 - a.x0, b.x1 - b.x0);
}
const firstColor = (d) => String((Array.isArray(d.color) && d.color[0]) || "").toLowerCase();

/** Gemini sometimes lists each shoe of a pair, or the same garment twice; those become one piece. */
function mergePieces(list) {
  const out = [];
  for (const p of list) {
    const shoes = subMeta(p.sub).main === "footwear";
    const same = out.find(
      (q) => q.sub === p.sub && q.box && p.box && (overlap(q.box, p.box) > 0.5 || (shoes && firstColor(q) === firstColor(p) && sideBySide(q.box, p.box))),
    );
    if (same) same.box = union(same.box, p.box);
    else out.push(p);
  }
  return out.slice(0, MAX_PIECES);
}

async function detectWithGemini(image, gender) {
  const out = await geminiJson(detectionPrompt(gender), [image], { timeoutMs: 45000, attemptMs: 30000, temperature: 0.2 });
  const list = Array.isArray(out) ? out : Array.isArray(out?.items) ? out.items : out?.sub ? [out] : [];
  const found = list
    .map((d) => ({ ...d, sub: String(d?.sub || "").toLowerCase().trim(), box: cleanBox(d?.box_2d || d?.box) }))
    .filter((d) => SUBS[d.sub])
    .sort((a, b) => (b.box ? boxArea(b.box) : 0) - (a.box ? boxArea(a.box) : 0));
  return mergePieces(found);
}

async function cropPiece(buffer, { width, height }, box) {
  const padY = (box.y1 - box.y0) * 0.06 + 12;
  const padX = (box.x1 - box.x0) * 0.06 + 12;
  const left = Math.max(0, Math.floor(((box.x0 - padX) / 1000) * width));
  const top = Math.max(0, Math.floor(((box.y0 - padY) / 1000) * height));
  const right = Math.min(width, Math.ceil(((box.x1 + padX) / 1000) * width));
  const bottom = Math.min(height, Math.ceil(((box.y1 + padY) / 1000) * height));
  return sharp(buffer, { failOn: "none" }).extract({ left, top, width: right - left, height: bottom - top }).webp({ quality: 85 }).toBuffer();
}

const labDist = (lab, i, ref) => Math.hypot(lab[i * 3] - ref[0], lab[i * 3 + 1] - ref[1], lab[i * 3 + 2] - ref[2]);

/** Pixel count of the largest connected foreground region. */
function largestBlob(isBg, w, h) {
  const seen = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let best = 0;
  for (let s = 0; s < w * h; s++) {
    if (isBg[s] || seen[s]) continue;
    let head = 0;
    let tail = 0;
    seen[s] = 1;
    queue[tail++] = s;
    while (head < tail) {
      const i = queue[head++];
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= w * h || isBg[j] || seen[j]) continue;
        seen[j] = 1;
        queue[tail++] = j;
      }
    }
    if (tail > best) best = tail;
  }
  return best;
}

/**
 * A product photographed on a plain backdrop gets a transparent cut-out (used by the 3D model and the wardrobe grid):
 * the backdrop is flood-filled in from the edges. Busy backgrounds, or a garment the same colour as its backdrop, get none.
 */
export async function plainBackgroundCutout(buffer) {
  const { data, info } = await sharp(buffer, { failOn: "none" })
    .resize(640, 640, { fit: "inside", withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const n = w * h;
  const lab = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) lab.set(rgbToLab([data[i * 3], data[i * 3 + 1], data[i * 3 + 2]]), i * 3);

  const border = [];
  for (let x = 0; x < w; x++) border.push(x, w + x, (h - 1) * w + x, (h - 2) * w + x);
  for (let y = 2; y < h - 2; y++) border.push(y * w, y * w + 1, y * w + w - 1, y * w + w - 2);
  const median = (c) => border.map((i) => lab[i * 3 + c]).sort((a, b) => a - b)[border.length >> 1];
  const bg = [median(0), median(1), median(2)];
  if (border.filter((i) => labDist(lab, i, bg) < 10).length / border.length < 0.8) return null;

  const isBg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (const i of border) {
    if (!isBg[i] && labDist(lab, i, bg) < 14) {
      isBg[i] = 1;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= n || isBg[j] || labDist(lab, j, bg) >= 16) continue;
      isBg[j] = 1;
      queue[tail++] = j;
    }
  }
  const removed = tail / n;
  if (removed < 0.12 || removed > 0.9) return null;

  const fg = [0, 0, 0];
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let i = 0; i < n; i++) {
    if (isBg[i]) continue;
    for (let c = 0; c < 3; c++) fg[c] += lab[i * 3 + c];
    const x = i % w;
    const y = (i - x) / w;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const kept = n - tail;
  if (Math.hypot(fg[0] / kept - bg[0], fg[1] / kept - bg[1], fg[2] / kept - bg[2]) < 18) return null;
  // A garment close to its backdrop's colour lets the fill leak inside it, leaving scattered fragments.
  if (largestBlob(isBg, w, h) < kept * 0.9) return null;
  let edges = 0;
  for (let y = minY; y <= maxY; y++) for (let x = minX + 1; x <= maxX; x++) if (isBg[y * w + x] !== isBg[y * w + x - 1]) edges++;
  if (edges / (maxY - minY + 1) > 5) return null;

  const alpha = Buffer.alloc(n);
  for (let i = 0; i < n; i++) alpha[i] = isBg[i] ? 0 : 255;
  const soft = await sharp(alpha, { raw: { width: w, height: h, channels: 1 } }).blur(0.8).extractChannel(0).raw().toBuffer();
  const pad = 6;
  const left = Math.max(0, minX - pad);
  const top = Math.max(0, minY - pad);
  return sharp(data, { raw: { width: w, height: h, channels: 3 } })
    .joinChannel(soft, { raw: { width: w, height: h, channels: 1 } })
    .extract({ left, top, width: Math.min(w, maxX + pad + 1) - left, height: Math.min(h, maxY + pad + 1) - top })
    .webp({ quality: 88, alphaQuality: 90 })
    .toBuffer();
}

/** Turn a detected piece into the fields stored on a wardrobe item. */
function itemFields({ sub, colors, palette, pattern, style, fit, brand, watch, perfume }, analysis) {
  const meta = subMeta(sub);
  const defaults = defaultsForSub(sub);
  const colorNames = [...new Set((colors || []).map((c) => normalizeColorName(c.name || c)).filter(Boolean))].slice(0, 3);
  const item = {
    category: { main: meta.main, sub },
    color: colorNames.length ? colorNames : ["gray"],
    palette: (palette || colors || []).filter((c) => c.hex),
    pattern: pattern || "solid",
    fit: fit || "regular",
    style: [...new Set([...(Array.isArray(style) ? style : []), ...defaults.style])].slice(0, 3),
    season: defaults.season,
    formality: defaults.formality,
    brand: typeof brand === "string" ? brand.slice(0, 60) : "",
    watch: meta.main === "watch" ? { strap: "leather", metal: "silver", strapColor: "brown", dial: "white", ...(watch || {}) } : undefined,
    perfume: meta.main === "perfume" ? (perfume ? perfumeFromDetection(perfume, sub) : blankPerfume()) : undefined,
    embedding: [],
    analysis,
  };
  if (item.perfume) {
    item.season = item.perfume.bestFor.seasons;
    item.brand = item.brand || item.perfume.brand || "";
  }
  item.name = autoName(item);
  if (!item.perfume) item.season = seasonsFor(item).seasons;
  return item;
}

async function piecesFromPhoto(image, found, notes) {
  const size = await sharp(image.buffer, { failOn: "none" }).metadata();
  const single = found.length === 1;
  return Promise.all(
    found.map(async (d) => {
      const whole = !d.box || (single && boxArea(d.box) > 0.55);
      const crop = whole ? image.buffer : await cropPiece(image.buffer, size, d.box);
      const cut = await plainBackgroundCutout(crop).catch(() => null);
      const metallicOk = ["watch", "accessory"].includes(subMeta(d.sub).main);
      const palette = await extractColors(cut || crop, 3, { exclude: metallicOk ? [] : METAL_COLORS }).catch(() => []);
      const [cropped, cutout] = await Promise.all([whole ? null : storeImage(crop, "piece", { keepSize: true }), cut ? storeImage(cut, "cutout", { keepSize: true }) : null]);
      const colors = Array.isArray(d.color) && d.color.length ? d.color : palette;
      return {
        ...itemFields({ ...d, colors, palette }, { source: "gemini", fromOutfit: found.length > 1, needsReview: false, ...(notes.length && { notes }) }),
        ...(cropped && { imageUrl: cropped.url }),
        cutoutUrl: cutout?.url || null,
        swatchUrl: null,
      };
    }),
  );
}

/**
 * Analyse a photo into one or more wardrobe items. Gemini lists each piece with a box; each piece gets its own
 * cropped photo (`imageUrl`) when the photo holds more than one. Without Gemini, the file name and colours are used.
 */
export async function analyzePhoto(image, filename, { gender } = {}) {
  const notes = [];
  if (geminiEnabled()) {
    try {
      const found = await detectWithGemini(image, gender);
      if (found.length) return await piecesFromPhoto(image, found, notes);
      notes.push("gemini: found no wardrobe item");
    } catch (e) {
      console.warn(`[gemini] couldn't analyse ${filename || "a photo"}: ${e.message}`);
      notes.push(`gemini: ${e.message}`);
    }
  }
  const guessed = guessSubFromName(filename);
  const metallicOk = guessed && ["watch", "accessory"].includes(subMeta(guessed).main);
  const colors = await extractColors(image.buffer, 3, { exclude: metallicOk ? [] : METAL_COLORS }).catch(() => []);
  if (guessed) return [itemFields({ sub: guessed, colors }, { source: "file name + colours", needsReview: true, notes })];
  // Nothing could tell what this is. It's stored as a placeholder type, named "<colour> item" and kept out of
  // recommendations until the user picks the real type.
  return [itemFields({ sub: "t-shirt", colors }, { source: "colours only", needsReview: true, unknownType: true, notes })];
}
