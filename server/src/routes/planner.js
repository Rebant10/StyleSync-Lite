import { Router } from "express";
import { db } from "../db/index.js";
import { requireAuth } from "../lib/auth.js";
import { badRequest, notFound, todayISO } from "../lib/http.js";
import { OCCASION_IDS } from "../../../shared/taxonomy.js";
import { buildContext } from "../engine/context.js";
import { outfitFeatures } from "../engine/features.js";
import { recommend } from "../engine/recommend.js";
import { trainStep } from "../engine/taste.js";
import { getForecast, getWeatherForDate } from "../services/weather.js";
import { hydratePieces, listItems, markWorn, normaliseRefs, refsFromPieces, ROLES } from "../services/wardrobe.js";

const router = Router();
router.use(requireAuth);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const checkDate = (d) => {
  if (!DATE_RE.test(d)) throw badRequest("Dates must look like YYYY-MM-DD");
  return d;
};
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return todayISO(d);
};

async function hydratePlan(userId, plan) {
  if (!plan) return null;
  const { pieces } = await hydratePieces(userId, plan.items || {});
  const strip = (i) => {
    if (!i) return null;
    const { embedding, ...rest } = i;
    return rest;
  };
  return {
    ...plan,
    pieces: { ...Object.fromEntries(ROLES.map((r) => [r, strip(pieces[r])])), accessories: (pieces.accessories || []).map(strip) },
  };
}

router.get("/", async (req, res) => {
  const start = req.query.from ? checkDate(String(req.query.from)) : todayISO();
  const days = Math.min(14, Math.max(1, Number(req.query.days) || 7));
  const end = addDays(start, days - 1);
  const [plans, forecast] = await Promise.all([
    db.plans.find({ userId: req.userId, date: { $gte: start, $lte: end } }),
    getForecast(req.user.homeCity),
  ]);
  const byDate = new Map(plans.map((p) => [p.date, p]));
  const out = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    out.push({ date, forecast: forecast.find((f) => f.date === date) || null, plan: await hydratePlan(req.userId, byDate.get(date)) });
  }
  res.json({ city: req.user.homeCity || "", days: out });
});

router.put("/:date", async (req, res) => {
  const date = checkDate(req.params.date);
  const refs = normaliseRefs(req.body.items || {});
  const plan = await db.plans.updateOne(
    { userId: req.userId, date },
    {
      $set: {
        userId: req.userId,
        date,
        items: refs,
        occasion: OCCASION_IDS.includes(req.body.occasion) ? req.body.occasion : "casual",
        note: String(req.body.note || "").slice(0, 140),
        match: Number(req.body.match) || null,
        worn: false,
      },
    },
    { upsert: true },
  );
  res.json(await hydratePlan(req.userId, plan));
});

router.post("/:date/auto", async (req, res) => {
  const date = checkDate(req.params.date);
  const occasion = OCCASION_IDS.includes(req.body.occasion) ? req.body.occasion : "college";
  const [weather, items, planned] = await Promise.all([
    getWeatherForDate(req.user.homeCity, date),
    listItems(req.userId),
    db.plans.find({ userId: req.userId, date: { $gte: addDays(date, -3), $lte: addDays(date, 3) } }),
  ]);
  // Avoid repeating tops/bottoms that are already planned for nearby days.
  const nearby = new Set(planned.filter((p) => p.date !== date).flatMap((p) => [p.items?.top, p.items?.bottom, p.items?.onepiece]).filter(Boolean));
  const pool = items.map((i) => (nearby.has(i._id) ? { ...i, lastWornAt: new Date().toISOString() } : i));
  const result = recommend({ items: pool, weather, occasion, time: req.body.time, taste: req.user.taste, gender: req.user.gender, limit: 1, undertone: req.user.grooming?.undertone });
  const best = result.outfits[0];
  if (!best) throw badRequest(`Add ${result.missing.join(", ") || "more items"} to your wardrobe to auto-plan`);
  const refs = refsFromPieces(best.items);
  const plan = await db.plans.updateOne(
    { userId: req.userId, date },
    { $set: { userId: req.userId, date, items: refs, occasion, note: best.reasons[0] || "", match: best.match, worn: false } },
    { upsert: true },
  );
  res.json(await hydratePlan(req.userId, plan));
});

router.post("/:date/worn", async (req, res) => {
  const date = checkDate(req.params.date);
  const plan = await db.plans.findOne({ userId: req.userId, date });
  if (!plan) throw notFound("Nothing planned for that day");
  await markWorn(req.userId, [...ROLES.map((r) => plan.items?.[r]), ...(plan.items?.accessories || [])], new Date(`${date}T12:00:00`).toISOString());
  const updated = await db.plans.updateOne({ _id: plan._id }, { $set: { worn: true } });
  const [{ pieces }, weather] = await Promise.all([hydratePieces(req.userId, plan.items), getWeatherForDate(req.user.homeCity, date)]);
  const { taste } = trainStep(req.user.taste, outfitFeatures(pieces, buildContext({ weather, occasion: plan.occasion })).vector, "wear");
  await db.users.updateOne({ _id: req.userId }, { $set: { taste } });
  res.json(await hydratePlan(req.userId, updated));
});

router.delete("/:date", async (req, res) => {
  await db.plans.deleteOne({ userId: req.userId, date: checkDate(req.params.date) });
  res.json({ ok: true });
});

export default router;
