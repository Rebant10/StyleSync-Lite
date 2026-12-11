import { UNDERTONE_PALETTES } from "../../../shared/grooming.js";
import { itemLabel, subMeta } from "../../../shared/taxonomy.js";
import { pickAccessories, pickPerfume, pickWatch } from "./accessories.js";
import { buildContext, conditionPhrase } from "./context.js";
import { itemPrefilterScore, occasionFit } from "./fit.js";
import { outfitFeatures } from "./features.js";
import { colorReason } from "./harmony.js";
import { normaliseTaste, predict } from "./taste.js";

const strip = (item) => {
  if (!item) return null;
  const { embedding, userId, ...rest } = item;
  return rest;
};

const topK = (list, ctx, k) =>
  list
    .map((i) => ({ i, s: itemPrefilterScore(i, ctx) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, k)
    .map((r) => r.i);

function outerwearOptions(outerwear, ctx) {
  if (!outerwear.length) return [null];
  const ranked = topK(outerwear, ctx, 4);
  if (ctx.temp < 14 || ctx.snow) return ranked;
  if (ctx.rain) {
    const rainy = ranked.filter((o) => subMeta(o.category?.sub)?.rainOk);
    return [null, ...(rainy.length ? rainy : ranked.slice(0, 2))];
  }
  if (ctx.temp < 25) return [null, ...ranked.slice(0, 3)];
  const smart = ranked.filter((o) => ["blazer", "nehru jacket"].includes(o.category?.sub));
  if (smart.length && ["office", "interview", "wedding", "festive", "date"].includes(ctx.occasion) && ctx.temp < 33) return [null, ...smart.slice(0, 2)];
  return [null];
}

const PLURAL_RE = /(shoes|sneakers|boots|heels|flats|sandals|loafers|juttis|kolhapuris|jeans|trousers|chinos|pants|joggers|shorts|leggings|palazzo|sunglasses|earrings)$/;

export const outfitKey = (o) =>
  ["top", "bottom", "onepiece", "outerwear", "footwear"].map((k) => o[k]?._id || "-").join(":");

/** The colour closest to the face (layer, else top / one-piece) against the user's undertone palette. */
function undertoneFit(o, undertone) {
  const pal = UNDERTONE_PALETTES[undertone];
  const color = (o.outerwear || o.onepiece || o.top)?.color?.[0];
  if (!pal || !color) return null;
  if (pal.best.includes(color)) return { undertone, color, good: true, bonus: 0.025 };
  if (pal.avoid.includes(color)) return { undertone, color, good: false, bonus: -0.03 };
  return null;
}

function reasonsFor(o, f, ctx, tone) {
  const out = [];
  const torso = o.onepiece || o.top;
  const b = f.breakdown;
  const t = Math.round(ctx.temp);
  out.push(colorReason(o, b.color));
  if (tone) {
    const c = tone.color.replace(/^\w/, (x) => x.toUpperCase());
    out.push(tone.good ? `${c} flatters your ${tone.undertone} undertone.` : `${c} near your face can wash out a ${tone.undertone} undertone.`);
  }

  if (o.outerwear && ctx.temp < 20) out.push(`The ${o.outerwear.category.sub} adds the warmth you need at ${t}°C.`);
  else if (ctx.temp >= 28 && b.weather >= 0.7) out.push(`Breathable ${torso?.category?.sub} keeps you cool at ${t}°C.`);
  else if (ctx.rain && o.footwear && subMeta(o.footwear.category?.sub)?.rainOk) out.push(`${o.footwear.category.sub.replace(/^\w/, (c) => c.toUpperCase())} can handle the rain.`);
  else if (b.weather < 0.55) out.push(`Not ideal for ${t}°C — consider ${ctx.temp >= 26 ? "a lighter top" : "adding a layer"}.`);
  else if (ctx.temp >= 33) out.push(`Manageable at ${t}°C — stay in the shade and pick breathable fabric.`);
  else if (ctx.rain) out.push(`Works at ${t}°C — just carry an umbrella for the ${conditionPhrase(ctx.condition)}.`);
  else out.push(`Comfortable for ${t}°C and ${conditionPhrase(ctx.condition)}.`);

  if (b.occasion >= 0.78) out.push(`Right formality for ${ctx.occasionNoun}.`);
  else if (b.occasion < 0.55) {
    const pieces = [torso, o.bottom, o.footwear].filter(Boolean);
    const weakest = pieces.sort((x, y) => occasionFit(x, ctx) - occasionFit(y, ctx))[0];
    if (weakest) {
      const label = itemLabel(weakest).toLowerCase();
      out.push(`The ${label} ${PLURAL_RE.test(label) ? "are" : "is"} the weak link for ${ctx.occasionNoun}.`);
    }
  }
  if (b.fresh < 0.6) out.push("You wore part of this very recently.");
  return out.slice(0, tone ? 4 : 3);
}

export function scoreOutfit(o, ctx, taste, undertone) {
  const f = outfitFeatures(o, ctx);
  const tone = undertoneFit(o, undertone);
  const p = Math.min(0.99, Math.max(0.01, predict(taste, f.vector) + (tone?.bonus || 0)));
  return { ...f, p, tone };
}

function completeLook(o, f, pools, ctx, gender) {
  const accessories = pickAccessories(pools.accessory, o, ctx, gender);
  const watch = pickWatch(pools.watch, { ...o, accessories }, ctx, f.formalityMean);
  const perfume = pickPerfume(pools.perfume, ctx);
  return { accessories, watch, perfume };
}

/**
 * Main entry: rank complete looks from a user's wardrobe.
 * `anchorId` forces a specific item into every look ("style this piece").
 */
export function recommend({ items, weather, occasion, time, taste, gender = "male", limit = 4, anchorId = null, undertone = null }) {
  const ctx = buildContext({ weather, occasion, time });
  const t = normaliseTaste(taste);
  const pools = { top: [], bottom: [], onepiece: [], outerwear: [], footwear: [], watch: [], perfume: [], accessory: [] };
  for (const it of items) if (pools[it.category?.main]) pools[it.category.main].push(it);

  const anchor = anchorId ? items.find((i) => i._id === anchorId) : null;
  if (anchor && ["watch", "perfume", "accessory"].includes(anchor.category?.main)) pools[anchor.category.main] = [anchor];
  const pin = (list, main, k) => {
    if (anchor?.category?.main === main) return [anchor];
    return topK(list, ctx, k);
  };

  const tops = pin(pools.top, "top", 8);
  const bottoms = pin(pools.bottom, "bottom", 7);
  const onepieces = anchor && ["top", "bottom"].includes(anchor.category.main) ? [] : pin(pools.onepiece, "onepiece", 5);
  const footwear = pools.footwear.length ? pin(pools.footwear, "footwear", 5) : [null];
  let outers = outerwearOptions(pools.outerwear, ctx);
  if (anchor?.category?.main === "outerwear") outers = [anchor];
  const useSeparates = !(anchor?.category?.main === "onepiece");

  const candidates = [];
  const push = (o) => {
    const f = scoreOutfit(o, ctx, t, undertone);
    candidates.push({ o, f });
  };
  if (useSeparates) {
    for (const top of tops) for (const bottom of bottoms) for (const shoe of footwear) for (const outer of outers) push({ top, bottom, footwear: shoe, outerwear: outer });
  }
  for (const one of onepieces) for (const shoe of footwear) for (const outer of outers) push({ onepiece: one, footwear: shoe, outerwear: outer });

  const missing = [];
  if (!pools.top.length && !pools.onepiece.length) missing.push("top");
  if (!pools.bottom.length && !pools.onepiece.length) missing.push("bottom");
  if (!pools.footwear.length) missing.push("footwear");

  if (!candidates.length) return { ctx, outfits: [], missing, considered: 0 };

  candidates.sort((a, b) => b.f.p - a.f.p);
  // A logistic score can still rank a hoodie at 39°C highly when everything else fits; drop
  // dealbreakers as long as enough sensible looks remain.
  const sensible = candidates.filter((c) => c.f.breakdown.weather >= 0.45 && c.f.breakdown.occasion >= 0.35);
  const ranked = sensible.length >= limit ? sensible : candidates;
  const chosen = [];
  const used = { top: new Map(), bottom: new Map(), onepiece: new Map(), footwear: new Map() };
  const pool = ranked.slice(0, 400);
  while (chosen.length < limit && pool.length) {
    let bestIdx = 0;
    let bestVal = -Infinity;
    pool.forEach((c, idx) => {
      let penalty = 0;
      for (const slot of ["top", "bottom", "onepiece"]) if (c.o[slot]) penalty += (used[slot].get(c.o[slot]._id) || 0) * 0.09;
      if (c.o.footwear) penalty += (used.footwear.get(c.o.footwear._id) || 0) * 0.03;
      const val = c.f.p - penalty;
      if (val > bestVal) {
        bestVal = val;
        bestIdx = idx;
      }
    });
    const [pick] = pool.splice(bestIdx, 1);
    chosen.push(pick);
    for (const slot of ["top", "bottom", "onepiece", "footwear"]) if (pick.o[slot]) used[slot].set(pick.o[slot]._id, (used[slot].get(pick.o[slot]._id) || 0) + 1);
  }

  chosen.sort((a, b) => b.f.p - a.f.p);
  const outfits = chosen.map(({ o, f }) => {
    const extras = completeLook(o, f, pools, ctx, gender);
    return {
      key: outfitKey(o),
      items: {
        top: strip(o.top),
        bottom: strip(o.bottom),
        onepiece: strip(o.onepiece),
        outerwear: strip(o.outerwear),
        footwear: strip(o.footwear),
        watch: strip(extras.watch.item),
        perfume: strip(extras.perfume.item),
        accessories: extras.accessories.map(strip),
      },
      match: Math.round(f.p * 100),
      score: Math.round(f.p * 1000) / 1000,
      base: Math.round(f.base * 1000) / 1000,
      breakdown: Object.fromEntries(Object.entries(f.breakdown).map(([k, v]) => [k, Math.round(v * 100)])),
      vector: f.vector.map((v) => Math.round(v * 1000) / 1000),
      reasons: reasonsFor(o, f, ctx, f.tone),
      notes: {
        watch: extras.watch.reason || extras.watch.suggestion?.text || null,
        perfume: extras.perfume.reason || extras.perfume.suggestion?.text || null,
        perfumeTip: extras.perfume.tip || null,
        perfumeSuggestion: extras.perfume.suggestion || null,
        watchSuggestion: extras.watch.suggestion || null,
      },
    };
  });

  return { ctx, outfits, missing, considered: candidates.length };
}

/** Score an arbitrary, user-assembled outfit (Try-On studio). */
export function evaluateOutfit({ pieces, weather, occasion, time, taste, gender, wardrobe = [], undertone = null }) {
  const ctx = buildContext({ weather, occasion, time });
  const o = { top: pieces.top, bottom: pieces.bottom, onepiece: pieces.onepiece, outerwear: pieces.outerwear, footwear: pieces.footwear };
  if (!o.top && !o.onepiece && !o.bottom) return { ctx, match: 0, breakdown: null, reasons: ["Pick at least a top or a dress to start."] };
  const f = scoreOutfit(o, ctx, taste, undertone);
  const pools = { watch: [], perfume: [], accessory: [] };
  for (const it of wardrobe) if (pools[it.category?.main]) pools[it.category.main].push(it);
  const watch = pieces.watch ? { item: pieces.watch, reason: null } : pickWatch(pools.watch, o, ctx, f.formalityMean);
  const perfume = pieces.perfume ? pickPerfume([pieces.perfume], ctx) : pickPerfume(pools.perfume, ctx);
  return {
    ctx,
    key: outfitKey(o),
    match: Math.round(f.p * 100),
    breakdown: Object.fromEntries(Object.entries(f.breakdown).map(([k, v]) => [k, Math.round(v * 100)])),
    vector: f.vector,
    reasons: reasonsFor(o, f, ctx, f.tone),
    suggestions: {
      watch: pieces.watch ? null : strip(watch.item),
      perfume: pieces.perfume ? null : strip(perfume.item),
      watchNote: watch.reason || watch.suggestion?.text || null,
      perfumeNote: perfume.reason || perfume.suggestion?.text || null,
      perfumeTip: perfume.tip || null,
    },
  };
}
