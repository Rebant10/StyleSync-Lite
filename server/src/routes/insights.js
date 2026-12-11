import { Router } from "express";
import { db } from "../db/index.js";
import { requireAuth } from "../lib/auth.js";
import { colorHex, isNeutral } from "../../../shared/colors.js";
import { CATEGORIES, CORE_CATEGORIES, itemLabel } from "../../../shared/taxonomy.js";
import { explainTaste } from "../engine/taste.js";
import { pairHarmony } from "../engine/harmony.js";

const router = Router();
router.use(requireAuth);

const strip = ({ embedding, userId, ...i }) => i;

function gaps(items, gender) {
  const has = (pred) => items.some(pred);
  const sub = (s) => (i) => i.category?.sub === s;
  const main = (m) => (i) => i.category?.main === m;
  const out = [];
  if (!has(main("footwear"))) out.push({ priority: 1, title: "No footwear yet", detail: "Every outfit needs shoes — add your most-worn pair first." });
  if (!has(main("outerwear"))) out.push({ priority: 2, title: "No layers for cool days", detail: "A denim jacket or neutral overshirt unlocks looks for winter mornings and AC classrooms." });
  if (!has((i) => (i.formality || 0) >= 4 && ["top", "onepiece"].includes(i.category?.main))) out.push({ priority: 2, title: "Nothing formal for vivas & interviews", detail: gender === "female" ? "A crisp blouse or a tailored dress covers presentations and interviews." : "One white or light-blue formal shirt covers vivas, interviews and placements." });
  if (!has((i) => i.category?.main === "footwear" && (i.formality || 0) >= 4)) out.push({ priority: 3, title: "No dressy shoes", detail: gender === "female" ? "Nude block heels or loafers work for both office and parties." : "Brown or black leather shoes are a must for formal days." });
  if (!has(main("watch"))) out.push({ priority: 3, title: "Add a watch", detail: "A minimal silver watch on a leather strap goes with 90% of outfits." });
  if (!has(main("perfume"))) out.push({ priority: 3, title: "Add a signature scent", detail: "Start with a fresh/citrus scent for daytime — it suits Indian summers best." });
  if (!has((i) => (i.style || []).some((s) => ["ethnic", "festive"].includes(s)))) out.push({ priority: 4, title: "Nothing for festivals", detail: gender === "female" ? "A kurti set or saree makes Diwali, Holi and weddings easy." : "A solid kurta (with a Nehru jacket) covers Diwali, Eid and weddings." });
  if (!has(sub("sneakers")) && !has(sub("sports shoes"))) out.push({ priority: 4, title: "No sneakers", detail: "White sneakers are the most versatile shoe for college." });
  const neutralBottoms = items.filter((i) => i.category?.main === "bottom" && isNeutral(i.color?.[0])).length;
  if (items.filter(main("bottom")).length >= 2 && !neutralBottoms) out.push({ priority: 3, title: "Bottoms are all bold colours", detail: "A pair of navy, black or beige bottoms will pair with almost every top you own." });
  return out.sort((a, b) => a.priority - b.priority);
}

function outfitPotential(items) {
  const tops = items.filter((i) => i.category?.main === "top");
  const bottoms = items.filter((i) => i.category?.main === "bottom");
  const shoes = items.filter((i) => i.category?.main === "footwear");
  const ones = items.filter((i) => i.category?.main === "onepiece");
  let combos = 0;
  for (const t of tops) for (const b of bottoms) if (pairHarmony(t.color?.[0], b.color?.[0]) >= 0.6) combos += Math.max(1, shoes.length);
  combos += ones.length * Math.max(1, shoes.length);
  return combos;
}

router.get("/", async (req, res) => {
  const [items, outfits, plans] = await Promise.all([
    db.clothes.find({ userId: req.userId }),
    db.outfits.countDocuments({ userId: req.userId }),
    db.plans.find({ userId: req.userId }),
  ]);
  const now = Date.now();
  const byCategory = CATEGORIES.map((c) => ({ id: c.id, label: c.label, count: items.filter((i) => i.category?.main === c.id).length }));

  const colorCounts = new Map();
  for (const i of items) {
    if (["perfume"].includes(i.category?.main)) continue;
    const c = i.color?.[0];
    if (c) colorCounts.set(c, (colorCounts.get(c) || 0) + 1);
  }
  const colors = [...colorCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, count]) => ({ name, count, hex: colorHex(name), neutral: isNeutral(name) }));

  const wearable = items.filter((i) => !["perfume"].includes(i.category?.main));
  const worn30 = wearable.filter((i) => i.lastWornAt && now - new Date(i.lastWornAt).getTime() < 30 * 86400000).length;
  const mostWorn = [...wearable].filter((i) => i.wearCount > 0).sort((a, b) => b.wearCount - a.wearCount).slice(0, 5).map(strip);
  const ghosts = wearable
    .filter((i) => !i.lastWornAt || now - new Date(i.lastWornAt).getTime() > 45 * 86400000)
    .sort((a, b) => (a.wearCount || 0) - (b.wearCount || 0))
    .slice(0, 6)
    .map(strip);
  const priced = items.filter((i) => Number(i.price) > 0);
  const costPerWear = priced
    .map((i) => ({ ...strip(i), cpw: Math.round(i.price / Math.max(1, i.wearCount || 0)) }))
    .sort((a, b) => b.cpw - a.cpw)
    .slice(0, 5);
  const coverage = CORE_CATEGORIES.map((c) => ({ id: c, covered: items.some((i) => i.category?.main === c || (c === "top" && i.category?.main === "onepiece")) }));

  res.json({
    totals: {
      items: items.length,
      outfitsSaved: outfits,
      daysPlanned: plans.length,
      daysWorn: plans.filter((p) => p.worn).length,
      totalWears: wearable.reduce((a, i) => a + (i.wearCount || 0), 0),
      wardrobeValue: priced.reduce((a, i) => a + Number(i.price), 0),
      utilisation: wearable.length ? Math.round((100 * worn30) / wearable.length) : 0,
      outfitPotential: outfitPotential(items),
    },
    byCategory,
    colors,
    mostWorn,
    ghosts,
    costPerWear,
    coverage,
    completeness: Math.round((100 * coverage.filter((c) => c.covered).length) / coverage.length),
    gaps: gaps(items, req.user.gender),
    taste: explainTaste(req.user.taste),
    names: Object.fromEntries(items.map((i) => [i._id, itemLabel(i)])),
  });
});

export default router;
