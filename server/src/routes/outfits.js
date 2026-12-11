import crypto from "node:crypto";
import { Router } from "express";
import { db } from "../db/index.js";
import { requireAuth } from "../lib/auth.js";
import { badRequest, notFound } from "../lib/http.js";
import { OCCASION_IDS } from "../../../shared/taxonomy.js";
import { groomingForOutfit } from "../../../shared/grooming.js";
import { buildContext } from "../engine/context.js";
import { outfitFeatures } from "../engine/features.js";
import { evaluateOutfit, recommend } from "../engine/recommend.js";
import { stylistAdvice } from "../engine/stylist.js";
import { trainStep } from "../engine/taste.js";
import { getWeather, getWeatherForDate } from "../services/weather.js";
import { hydratePieces, listItems, markWorn, normaliseRefs, ROLES } from "../services/wardrobe.js";

const router = Router();
router.use(requireAuth);

const occasionOf = (v) => (OCCASION_IDS.includes(v) ? v : "casual");
const timeOf = (v) => (v === "evening" ? "evening" : "day");

/** Hair and beard styling for one outfit, reachable from the user's current lengths. */
function outfitGrooming(user, items, occasion) {
  const worn = [items.onepiece, items.top, items.bottom, items.outerwear, items.footwear].filter(Boolean);
  const formality = worn.length ? worn.reduce((s, i) => s + (i.formality || 2), 0) / worn.length : 2.5;
  return groomingForOutfit({
    gender: user.gender,
    grooming: user.grooming || {},
    avatar: user.avatar || {},
    occasion,
    styleTags: [...new Set(worn.flatMap((i) => i.style || []))],
    formality,
  });
}

router.get("/recommend", async (req, res) => {
  const city = String(req.query.city || req.user.homeCity || "");
  const weather = req.query.date ? await getWeatherForDate(city, String(req.query.date)) : await getWeather(city);
  const items = await listItems(req.userId);
  const result = recommend({
    items,
    weather,
    occasion: occasionOf(req.query.occasion),
    time: timeOf(req.query.time),
    taste: req.user.taste,
    gender: req.user.gender,
    limit: Math.min(6, Number(req.query.limit) || 4),
    anchorId: req.query.anchor ? String(req.query.anchor) : null,
    undertone: req.user.grooming?.undertone,
  });
  const outfits = result.outfits.map((o) => ({ ...o, grooming: outfitGrooming(req.user, o.items, result.ctx.occasion) }));
  const stylist = await stylistAdvice(outfits, result.ctx, req.user);
  res.json({ weather, context: result.ctx, outfits, stylist, missing: result.missing, considered: result.considered, wardrobeSize: items.length });
});

router.post("/evaluate", async (req, res) => {
  const refs = normaliseRefs(req.body.items || {});
  const city = String(req.body.city || req.user.homeCity || "");
  const [{ pieces }, weather, wardrobe] = await Promise.all([hydratePieces(req.userId, refs), getWeather(city), listItems(req.userId)]);
  const out = evaluateOutfit({ pieces, weather, occasion: occasionOf(req.body.occasion), time: timeOf(req.body.time), taste: req.user.taste, gender: req.user.gender, wardrobe, undertone: req.user.grooming?.undertone });
  res.json({ ...out, weather });
});

/** Feedback trains the user's personal taste model. */
router.post("/feedback", async (req, res) => {
  const signal = String(req.body.signal || "");
  if (!["like", "dislike", "save", "wear"].includes(signal)) throw badRequest("signal must be like, dislike, save or wear");
  const refs = normaliseRefs(req.body.items || {});
  const { pieces } = await hydratePieces(req.userId, refs);
  const city = String(req.body.city || req.user.homeCity || "");
  const weather = await getWeather(city);
  const ctx = buildContext({ weather, occasion: occasionOf(req.body.occasion), time: timeOf(req.body.time) });
  const { vector } = outfitFeatures(pieces, ctx);
  const { taste, before, after } = trainStep(req.user.taste, vector, signal);
  await db.users.updateOne({ _id: req.userId }, { $set: { taste } });
  res.json({ ok: true, before: Math.round(before * 100), after: Math.round(after * 100), samples: taste.samples });
});

async function hydrateSaved(userId, outfits) {
  const ids = [...new Set(outfits.flatMap((o) => [...ROLES.map((r) => o.items?.[r]), ...(o.items?.accessories || [])]).filter(Boolean))];
  const docs = ids.length ? await db.clothes.find({ userId, _id: { $in: ids } }) : [];
  const byId = new Map(docs.map(({ embedding, ...d }) => [d._id, d]));
  return outfits.map((o) => ({
    ...o,
    pieces: {
      ...Object.fromEntries(ROLES.map((r) => [r, o.items?.[r] ? byId.get(o.items[r]) || null : null])),
      accessories: (o.items?.accessories || []).map((id) => byId.get(id)).filter(Boolean),
    },
    missingItems: [...ROLES.map((r) => o.items?.[r]), ...(o.items?.accessories || [])].filter((id) => id && !byId.has(id)).length,
  }));
}

router.get("/", async (req, res) => {
  const outfits = await db.outfits.find({ userId: req.userId }, { sort: { createdAt: -1 } });
  res.json(await hydrateSaved(req.userId, outfits));
});

router.post("/", async (req, res) => {
  const refs = normaliseRefs(req.body.items || {});
  const { pieces } = await hydratePieces(req.userId, refs);
  if (!pieces.top && !pieces.onepiece && !pieces.bottom) throw badRequest("Those items are no longer in your wardrobe");
  const doc = await db.outfits.insertOne({
    userId: req.userId,
    name: String(req.body.name || "").slice(0, 60) || null,
    items: refs,
    occasion: occasionOf(req.body.occasion),
    time: timeOf(req.body.time),
    city: String(req.body.city || req.user.homeCity || "").slice(0, 60),
    weather: req.body.weather ? { temp: Number(req.body.weather.temp) || null, condition: String(req.body.weather.condition || "").slice(0, 30) } : null,
    explanation: String(req.body.explanation || "").slice(0, 600),
    tips: Array.isArray(req.body.tips) ? req.body.tips.map(String).slice(0, 5) : [],
    match: Number(req.body.match) || null,
    source: ["stylist", "tryon", "planner", "manual"].includes(req.body.source) ? req.body.source : "manual",
    shareId: null,
    wornCount: 0,
  });
  const vectorCtx = buildContext({ weather: req.body.weather || (await getWeather(doc.city)), occasion: doc.occasion, time: doc.time });
  const { taste } = trainStep(req.user.taste, outfitFeatures(pieces, vectorCtx).vector, "save");
  await db.users.updateOne({ _id: req.userId }, { $set: { taste } });
  const [hydrated] = await hydrateSaved(req.userId, [doc]);
  res.status(201).json(hydrated);
});

router.delete("/:id", async (req, res) => {
  const removed = await db.outfits.deleteOne({ _id: req.params.id, userId: req.userId });
  if (!removed) throw notFound("Look not found");
  res.json({ ok: true });
});

router.post("/:id/share", async (req, res) => {
  const outfit = await db.outfits.findOne({ _id: req.params.id, userId: req.userId });
  if (!outfit) throw notFound("Look not found");
  const shareId = outfit.shareId || crypto.randomBytes(6).toString("base64url");
  await db.outfits.updateOne({ _id: outfit._id }, { $set: { shareId } });
  res.json({ shareId, path: `/look/${shareId}` });
});

router.delete("/:id/share", async (req, res) => {
  await db.outfits.updateOne({ _id: req.params.id, userId: req.userId }, { $set: { shareId: null } });
  res.json({ ok: true });
});

router.post("/:id/wear", async (req, res) => {
  const outfit = await db.outfits.findOne({ _id: req.params.id, userId: req.userId });
  if (!outfit) throw notFound("Look not found");
  const ids = [...ROLES.map((r) => outfit.items?.[r]), ...(outfit.items?.accessories || [])];
  await markWorn(req.userId, ids);
  await db.outfits.updateOne({ _id: outfit._id }, { $inc: { wornCount: 1 }, $set: { lastWornAt: new Date().toISOString() } });
  const { pieces } = await hydratePieces(req.userId, outfit.items);
  const ctx = buildContext({ weather: outfit.weather || (await getWeather(outfit.city)), occasion: outfit.occasion, time: outfit.time });
  const { taste } = trainStep(req.user.taste, outfitFeatures(pieces, ctx).vector, "wear");
  await db.users.updateOne({ _id: req.userId }, { $set: { taste } });
  res.json({ ok: true });
});

export default router;
