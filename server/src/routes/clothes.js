import { Router } from "express";
import multer from "multer";
import { db } from "../db/index.js";
import { requireAuth } from "../lib/auth.js";
import { badRequest, notFound } from "../lib/http.js";
import { analyzePhoto, deleteStoredImage, readImage, storeImage } from "../lib/images.js";
import { normalizeColorName } from "../../../shared/colors.js";
import {
  FITS, PATTERNS, SEASONS, STYLE_TAGS, SUBS, WATCH_DIALS, WATCH_METALS, WATCH_STRAPS, autoName, defaultsForSub, seasonsFor,
} from "../../../shared/taxonomy.js";
import { perfumeById } from "../../../shared/perfumes.js";
import { blankPerfume, cleanPerfume } from "../lib/perfume.js";
import { SEASON_RULE } from "../services/wardrobe.js";

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 12 },
  fileFilter: (_req, file, cb) => (file.mimetype.startsWith("image/") ? cb(null, true) : cb(badRequest(`${file.originalname} is not an image`))),
});

const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
const strList = (v, allowed, max = 6) => (Array.isArray(v) ? [...new Set(v.map((x) => String(x).toLowerCase().trim()).filter((x) => !allowed || allowed.includes(x)))].slice(0, max) : undefined);

/** Validate & normalise editable item fields from a request body. */
function cleanItemFields(body, existing = {}) {
  const out = {};
  if (body.category?.sub !== undefined) {
    const sub = String(body.category.sub).toLowerCase();
    if (!SUBS[sub]) throw badRequest(`Unknown item type "${sub}"`);
    out.category = { main: SUBS[sub].main, sub };
  }
  if (body.name !== undefined) out.name = String(body.name).trim().slice(0, 80);
  if (body.brand !== undefined) out.brand = String(body.brand).trim().slice(0, 60);
  if (body.notes !== undefined) out.notes = String(body.notes).trim().slice(0, 400);
  if (body.color !== undefined) {
    const colors = strList(body.color, null, 3)?.map(normalizeColorName);
    if (!colors?.length) throw badRequest("Pick at least one colour");
    out.color = colors;
  }
  if (body.pattern !== undefined) out.pattern = oneOf(body.pattern, PATTERNS, "solid");
  if (body.fit !== undefined) out.fit = oneOf(body.fit, FITS, "regular");
  if (body.style !== undefined) out.style = strList(body.style, STYLE_TAGS) || [];
  if (body.season !== undefined) out.season = strList(body.season, [...SEASONS, "all"]) || [];
  if (body.formality !== undefined) out.formality = Math.max(1, Math.min(5, Math.round(Number(body.formality) || 2)));
  if (body.price !== undefined) out.price = body.price === null || body.price === "" ? null : Math.max(0, Math.round(Number(body.price) || 0));
  if (body.favorite !== undefined) out.favorite = Boolean(body.favorite);
  const main = out.category?.main || existing.category?.main;
  if (main === "watch" && body.watch) {
    const strapColor = normalizeColorName(body.watch.strapColor || "brown");
    const prev = existing.watch;
    out.watch = {
      strap: oneOf(body.watch.strap, WATCH_STRAPS, "leather"),
      metal: oneOf(body.watch.metal, WATCH_METALS, "silver"),
      strapColor,
      dial: oneOf(normalizeColorName(body.watch.dial || "white"), WATCH_DIALS, "white"),
      // The exact shade measured from the photo stays only while the strap colour is still the measured one.
      ...(prev?.strapHex && prev.strapColor === strapColor && { strapHex: prev.strapHex }),
    };
  }
  if (main === "perfume" && body.perfume) {
    const known = body.perfume.catalogId ? perfumeById(String(body.perfume.catalogId)) : null;
    out.perfume = cleanPerfume(body.perfume, out.category?.sub || existing.category?.sub);
    if (known && out.category?.sub === undefined && existing.category?.sub !== known.type && SUBS[known.type]) out.category = { main: "perfume", sub: known.type };
    // A perfume's seasons are its "best for" seasons, so wardrobe filters and insights see the same thing.
    out.season = out.perfume.bestFor.seasons;
  }
  return out;
}

const strip = ({ embedding, ...rest }) => ({ ...rest, hasEmbedding: Boolean(embedding?.length) });

function lookalike(embedding, items) {
  if (!embedding?.length) return null;
  let best = null;
  for (const i of items) {
    if (!i.embedding?.length || i.embedding.length !== embedding.length) continue;
    let s = 0;
    for (let k = 0; k < embedding.length; k++) s += embedding[k] * i.embedding[k];
    if (s > 0.95 && (!best || s > best.s)) best = { s, id: i._id, name: i.name };
  }
  return best && { id: best.id, name: best.name };
}

function saveDetected(userId, imageUrl, meta, existing) {
  const similar = lookalike(meta.embedding, existing);
  return db.clothes.insertOne({
    userId,
    imageUrl,
    ...meta,
    analysis: { ...meta.analysis, ...(similar && { similarTo: similar }) },
    seasonRule: SEASON_RULE,
    wearCount: 0,
    lastWornAt: null,
    favorite: false,
    source: "upload",
  });
}

// Where on the body an item goes, so pieces cut from one outfit photo can be matched to the items made from it.
const SLOTS = { top: "upper", outerwear: "upper", bottom: "lower", onepiece: "dress", footwear: "shoes" };
const slotOf = (main) => SLOTS[main] || main;

router.get("/", async (req, res) => {
  const filter = { userId: req.userId };
  if (req.query.main && req.query.main !== "all") filter["category.main"] = String(req.query.main);
  let items = await db.clothes.find(filter, { sort: { createdAt: -1 } });
  const q = String(req.query.q || "").trim().toLowerCase();
  if (q) {
    items = items.filter((i) =>
      [i.name, i.brand, i.category?.main, i.category?.sub, ...(i.color || []), ...(i.style || []), i.pattern, i.perfume?.family, i.perfume?.notes]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }
  res.json(items.map(strip));
});

router.get("/:id", async (req, res) => {
  const item = await db.clothes.findOne({ _id: req.params.id, userId: req.userId });
  if (!item) throw notFound("Item not found");
  res.json(strip(item));
});

router.post("/upload", upload.array("images", 12), async (req, res) => {
  if (!req.files?.length) throw badRequest("Choose at least one photo");
  const created = [];
  const failed = [];
  const existing = await db.clothes.find({ userId: req.userId });
  for (const file of req.files) {
    try {
      const stored = await storeImage(file.buffer);
      const pieces = await analyzePhoto({ buffer: stored.buffer, mimeType: stored.mimeType }, file.originalname, { gender: req.user.gender });
      for (const meta of pieces) created.push(strip(await saveDetected(req.userId, stored.url, meta, existing)));
      // Each piece of an outfit photo keeps its own crop, so the full photo isn't needed.
      if (pieces.every((p) => p.imageUrl)) await deleteStoredImage(stored.url).catch(() => {});
    } catch (e) {
      console.error("[upload]", file.originalname, e);
      failed.push({ file: file.originalname, error: e.message });
    }
  }
  res.status(created.length ? 201 : 400).json({ items: created, failed });
});

router.post("/", async (req, res) => {
  const sub = String(req.body?.category?.sub || "").toLowerCase();
  if (!SUBS[sub]) throw badRequest("Choose what kind of item this is");
  const fields = cleanItemFields({ ...req.body, color: req.body.color?.length ? req.body.color : ["gray"] });
  const d = defaultsForSub(sub);
  const main = SUBS[sub].main;
  const base = {
    userId: req.userId,
    imageUrl: null,
    pattern: "solid",
    fit: "regular",
    style: d.style,
    season: d.season,
    formality: d.formality,
    ...(main === "watch" && { watch: { strap: "leather", metal: "silver", strapColor: "brown", dial: "white" } }),
    ...(main === "perfume" && { perfume: blankPerfume() }),
    ...fields,
  };
  if (!fields.season && main !== "perfume") base.season = seasonsFor({ ...base, name: base.name || autoName(base) }).seasons;
  const doc = await db.clothes.insertOne({
    ...base,
    name: base.name || autoName(base),
    seasonRule: SEASON_RULE,
    embedding: [],
    wearCount: 0,
    lastWornAt: null,
    favorite: false,
    source: "quick-add",
  });
  res.status(201).json(strip(doc));
});

router.patch("/:id", async (req, res) => {
  const existing = await db.clothes.findOne({ _id: req.params.id, userId: req.userId });
  if (!existing) throw notFound("Item not found");
  const set = cleanItemFields(req.body || {}, existing);
  if (set.category && set.category.main !== existing.category?.main) {
    if (set.category.main === "watch" && !set.watch && !existing.watch) set.watch = { strap: "leather", metal: "silver", strapColor: "brown", dial: "white" };
    if (set.category.main === "perfume" && !set.perfume && !existing.perfume) set.perfume = blankPerfume();
  }
  const unknown = existing.analysis?.unknownType;
  const next = { ...existing, ...set, ...(unknown && set.category && { analysis: { ...existing.analysis, unknownType: false } }) };
  if ((set.name === undefined || set.name === existing.name) && (!existing.name || existing.name === autoName(existing))) {
    const name = autoName(next);
    if (name && name !== existing.name) set.name = name;
  } else if (set.name === "") set.name = autoName(next);
  if (unknown && set.category) set["analysis.unknownType"] = false;
  if (!unknown || set.category) set["analysis.needsReview"] = false;
  if (set.category && set.category.sub !== existing.category?.sub && existing.embedding?.length) set["analysis.corrected"] = true;
  const updated = await db.clothes.updateOne({ _id: existing._id, userId: req.userId }, { $set: set });
  res.json(strip(updated));
});

/** Run detection again on an item's photo (e.g. one added before Gemini was set up). */
router.post("/:id/redetect", async (req, res) => {
  const item = await db.clothes.findOne({ _id: req.params.id, userId: req.userId });
  if (!item) throw notFound("Item not found");
  if (!item.imageUrl) throw badRequest("This item has no photo to analyse");
  const image = await readImage(item.imageUrl);
  const pieces = await analyzePhoto(image, item.name, { gender: req.user.gender });
  // The item was probably detected wrongly, so it becomes the photo's main piece rather than keeping its old type.
  // Pieces already saved as other items from the same photo stay theirs.
  const existing = await db.clothes.find({ userId: req.userId });
  const taken = new Set(existing.filter((i) => i.imageUrl === item.imageUrl && i._id !== item._id).map((i) => slotOf(i.category?.main)));
  const free = pieces.filter((p) => !taken.has(slotOf(p.category.main)));
  const meta = free[0] || pieces[0];
  await Promise.all([deleteStoredImage(item.cutoutUrl), deleteStoredImage(item.swatchUrl)]).catch(() => {});
  // The item keeps its own photo; a crop made from it this time isn't needed.
  const { name, imageUrl: crop, ...fields } = meta;
  if (crop) await deleteStoredImage(crop).catch(() => {});
  const keepName = item.name && item.name !== autoName(item) && meta.category.main === item.category?.main;
  const updated = await db.clothes.updateOne({ _id: item._id }, { $set: { ...fields, name: keepName ? item.name : name, cutoutUrl: meta.cutoutUrl || null, swatchUrl: meta.swatchUrl || null } });
  // What the item used to be, if the photo really has one, is kept as its own item.
  const old = slotOf(item.category?.main);
  const kept = slotOf(meta.category.main) !== old && free.find((p) => p !== meta && slotOf(p.category.main) === old);
  const added = kept ? [strip(await saveDetected(req.userId, item.imageUrl, kept, existing))] : [];
  const unused = pieces.filter((p) => p !== meta && p !== kept);
  await Promise.all(unused.flatMap((p) => [deleteStoredImage(p.imageUrl), deleteStoredImage(p.cutoutUrl), deleteStoredImage(p.swatchUrl)])).catch(() => {});
  res.json({ ...strip(updated), added });
});

router.delete("/:id", async (req, res) => {
  const item = await db.clothes.findOne({ _id: req.params.id, userId: req.userId });
  if (!item) throw notFound("Item not found");
  await db.clothes.deleteOne({ _id: item._id, userId: req.userId });
  const shared = item.imageUrl ? await db.clothes.countDocuments({ userId: req.userId, imageUrl: item.imageUrl }) : 0;
  await Promise.all([shared ? null : deleteStoredImage(item.imageUrl), deleteStoredImage(item.cutoutUrl), deleteStoredImage(item.swatchUrl)]).catch(() => {});
  res.json({ ok: true, id: item._id });
});

router.post("/:id/wear", async (req, res) => {
  const item = await db.clothes.updateOne(
    { _id: req.params.id, userId: req.userId },
    { $inc: { wearCount: 1 }, $set: { lastWornAt: new Date().toISOString() } },
  );
  if (!item) throw notFound("Item not found");
  res.json(strip(item));
});

export default router;
