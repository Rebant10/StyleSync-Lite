import { colorInfo, normalizeColorName } from "../../../shared/colors.js";
import { chosen, inferBestFor, profileOf } from "../../../shared/scent.js";
import { PERFUME_FAMILIES, subMeta } from "../../../shared/taxonomy.js";
import { clamp01 } from "./context.js";
import { pairHarmony } from "./harmony.js";

const BROWNS = new Set(["brown", "tan", "camel", "chocolate", "rust", "khaki"]);
const leatherFamily = (c) => {
  const n = normalizeColorName(c);
  if (BROWNS.has(n)) return "brown";
  if (["black", "charcoal", "gunmetal"].includes(n)) return "black";
  return n;
};

// ─── Perfume ───────────────────────────────────────────────────────────────────

function heatLevel(temp) {
  return temp >= 31 ? 1 : temp >= 26 ? 0.8 : temp >= 20 ? 0.55 : temp >= 13 ? 0.3 : 0.1;
}

const QUIET_OCCASIONS = new Set(["office", "interview", "college", "sports", "travel"]);
const STATEMENT_OCCASIONS = new Set(["party", "date", "wedding", "festive"]);

/**
 * How well a perfume suits today. Works from its notes (top, heart, base) when it has them, else its family,
 * and leans on "best for" — firmly when the user chose it, gently when it was worked out from the notes.
 */
export function scorePerfumeProfile(meta, ctx) {
  const { sub } = meta;
  const profile = profileOf(meta, sub);
  const fam = PERFUME_FAMILIES.find((f) => f.id === profile.family) || PERFUME_FAMILIES[0];
  const intensity = meta.intensity || profile.intensity;
  const weatherFit = 1 - Math.abs(1 - profile.w - heatLevel(ctx.temp));
  const eveningNeed = ctx.evening ? 1 : STATEMENT_OCCASIONS.has(ctx.occasion) ? 0.65 : 0.1;
  const timeFit = 1 - Math.abs(profile.e - eveningNeed);
  let intensityFit = 0.8;
  if (QUIET_OCCASIONS.has(ctx.occasion)) intensityFit = intensity === "strong" ? 0.25 : intensity === "light" ? 1 : 0.85;
  if (STATEMENT_OCCASIONS.has(ctx.occasion)) intensityFit = intensity === "light" ? 0.55 : intensity === "strong" ? (ctx.temp > 30 ? 0.6 : 1) : 0.9;
  if (ctx.occasion === "casual" && !ctx.evening) intensityFit = intensity === "strong" ? 0.55 : intensity === "light" ? 0.95 : 0.9;
  let score = 0.42 * weatherFit + 0.3 * timeFit + 0.28 * intensityFit;
  const timeOfDay = meta.bestFor?.time || meta.timeOfDay || "any";
  if (timeOfDay === "night" && !ctx.evening) score -= 0.08;
  if (timeOfDay === "day" && ctx.evening) score -= 0.06;
  const bestFor = meta.bestFor || inferBestFor(profile);
  const own = chosen(meta).bestFor;
  if (bestFor.seasons?.length && ctx.season) score += bestFor.seasons.includes(ctx.season) ? 0.05 : own ? -0.1 : -0.03;
  if (bestFor.occasions?.length) score += bestFor.occasions.includes(ctx.occasion) ? (own ? 0.12 : 0.07) : own ? -0.06 : 0;
  if (ctx.season === "monsoon" && profile.w > 0.72) score -= 0.05;
  if (sub === "attar" && ["festive", "wedding"].includes(ctx.occasion)) score += 0.12;
  if (sub === "deodorant" && ctx.occasion !== "sports") score -= 0.2;
  if (ctx.occasion === "sports" && !["fresh", "citrus", "aquatic"].includes(fam.id)) score -= 0.15;
  return { score: clamp01(score), family: fam, profile };
}

const listOf = (arr) => (arr.length > 1 ? `${arr.slice(0, -1).join(", ")} and ${arr[arr.length - 1]}` : arr[0]);

/** The notes that make the case for today: the coolest in the heat, the warmest in the cold. */
function telling(profile, ctx) {
  const by = ctx.temp >= 26 ? (i) => 1 - i.w : ctx.temp <= 18 ? (i) => i.w : ctx.evening ? (i) => i.e : (i) => 1 - Math.abs(i.w - 0.5);
  const seen = new Set();
  return [...profile.known]
    .sort((a, b) => by(b.info) * b.weight - by(a.info) * a.weight)
    .map((k) => k.note.toLowerCase())
    .filter((n) => !seen.has(n) && seen.add(n))
    .slice(0, 2);
}

function perfumeReason(fam, ctx, intensity, profile) {
  const t = Math.round(ctx.temp);
  const w = profile?.known.length ? profile.w : 0.5;
  const heat =
    ctx.temp >= 28
      ? w < 0.55 ? `stay crisp at ${t}°C` : `hold up at ${t}°C if you go easy on it`
      : ctx.temp <= 15
        ? w > 0.5 ? `warm up nicely in ${t}°C air` : `keep things clean and bright in ${t}°C air`
        : `suit mild ${t}°C weather`;
  const vibe = QUIET_OCCASIONS.has(ctx.occasion)
    ? intensity === "strong" ? "need a light hand — one spray only" : "won't overpower people around you"
    : ctx.evening ? "have the depth for an evening out" : STATEMENT_OCCASIONS.has(ctx.occasion) ? "leave a memorable impression" : "stay easy-going all day";
  const notes = profile?.known.length ? telling(profile, ctx) : [];
  const lead = notes.length ? `Its ${listOf(notes)}` : `${fam.label} notes (${fam.notes})`;
  return `${lead} ${heat} and ${vibe}.`;
}

export function applicationTip(ctx, intensity = "moderate") {
  const sprays = intensity === "strong" ? 1 : QUIET_OCCASIONS.has(ctx.occasion) ? 2 : 3;
  const where = ctx.temp >= 28 ? "on your chest and the back of your neck (cooler, less sweat)" : "on wrists and neck pulse points";
  return `${sprays} spray${sprays > 1 ? "s" : ""} ${where}${ctx.temp >= 28 ? "; carry a travel atomiser for a top-up" : ""}.`;
}

export function pickPerfume(perfumes, ctx) {
  const ranked = perfumes
    .map((p) => {
      const meta = p.perfume || {};
      const { score, family, profile } = scorePerfumeProfile({ ...meta, sub: p.category?.sub }, ctx);
      return { item: p, score, family, profile, intensity: meta.intensity || profile.intensity };
    })
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (best && best.score >= 0.45) {
    return {
      item: best.item,
      score: best.score,
      reason: perfumeReason(best.family, ctx, best.intensity, best.profile),
      tip: applicationTip(ctx, best.intensity),
    };
  }
  const ideal = PERFUME_FAMILIES.map((f) => ({ f, ...scorePerfumeProfile({ family: f.id, intensity: QUIET_OCCASIONS.has(ctx.occasion) ? "light" : "moderate" }, ctx) })).sort((a, b) => b.score - a.score)[0];
  return {
    item: null,
    score: 0,
    suggestion: {
      family: ideal.f.id,
      label: ideal.f.label,
      notes: ideal.f.notes,
      text: best
        ? `None of your perfumes fit ${ctx.occasionNoun} at ${Math.round(ctx.temp)}°C. A ${ideal.f.label.toLowerCase()} scent (${ideal.f.notes}) would.`
        : `Add a perfume to complete your looks — for today a ${ideal.f.label.toLowerCase()} scent (${ideal.f.notes}) is ideal.`,
    },
    tip: applicationTip(ctx),
  };
}

// ─── Watch ─────────────────────────────────────────────────────────────────────

const WATCH_OCCASION = {
  sports: { smartwatch: 1, "digital watch": 1, "diver watch": 0.6, "field watch": 0.5, chronograph: 0.3, "dress watch": 0.05 },
  interview: { "dress watch": 1, chronograph: 0.75, "diver watch": 0.6, "field watch": 0.45, smartwatch: 0.35, "digital watch": 0.1 },
  wedding: { "dress watch": 1, chronograph: 0.7, "diver watch": 0.5, "field watch": 0.35, smartwatch: 0.15, "digital watch": 0.05 },
  festive: { "dress watch": 1, chronograph: 0.75, "diver watch": 0.55, "field watch": 0.4, smartwatch: 0.3, "digital watch": 0.1 },
  office: { "dress watch": 0.95, chronograph: 0.9, "diver watch": 0.8, "field watch": 0.65, smartwatch: 0.65, "digital watch": 0.25 },
};

export function scoreWatch(watch, outfit, ctx, outfitFormality) {
  const sub = watch.category?.sub;
  const wf = Number(watch.formality) || subMeta(sub)?.formality || 3;
  const formalityFit = clamp01(1 - Math.abs(wf - outfitFormality) / 3.5);
  const occFit = WATCH_OCCASION[ctx.occasion]?.[sub] ?? (sub === "dress watch" ? 0.65 : 0.85);
  const meta = watch.watch || {};
  let strapFit = 0.7;
  const shoeColor = outfit.footwear?.color?.[0];
  const belt = (outfit.accessories || []).find((a) => a.category?.sub === "belt");
  if (meta.strap === "leather" && shoeColor) {
    const match = leatherFamily(meta.strapColor || watch.color?.[0]) === leatherFamily(shoeColor);
    const clash = ["brown", "black"].includes(leatherFamily(meta.strapColor)) && ["brown", "black"].includes(leatherFamily(shoeColor)) && !match;
    strapFit = match ? 1 : clash ? 0.3 : 0.65;
    if (belt && leatherFamily(belt.color?.[0]) === leatherFamily(meta.strapColor)) strapFit = Math.min(1, strapFit + 0.1);
  } else if (meta.strap === "metal") {
    strapFit = 0.8;
  }
  const torso = outfit.onepiece || outfit.top;
  const harmony = torso ? pairHarmony(meta.strapColor || watch.color?.[0] || "silver", torso.color?.[0] || "gray") : 0.7;
  const score = 0.3 * formalityFit + 0.35 * occFit + 0.2 * strapFit + 0.15 * harmony;
  return { score: clamp01(score), strapFit };
}

function watchReason(watch, outfit, ctx, strapFit) {
  const meta = watch.watch || {};
  const sub = watch.category?.sub || "watch";
  if (ctx.occasion === "sports") return `A ${sub} tracks your workout and survives sweat.`;
  if (meta.strap === "leather" && strapFit >= 0.95 && outfit.footwear) return `The ${meta.strapColor || ""} leather strap matches your ${outfit.footwear.color?.[0]} ${outfit.footwear.category?.sub} — the classic leather-matching rule.`.replace("  ", " ");
  if (sub === "dress watch") return `A slim dress watch keeps a ${ctx.occasionShort} look refined.`;
  if (meta.strap === "metal") return `The ${meta.metal || "steel"} bracelet goes with any palette and adds polish.`;
  return `The ${sub} balances the formality of this outfit.`;
}

export function pickWatch(watches, outfit, ctx, outfitFormality) {
  const ranked = watches.map((w) => ({ w, ...scoreWatch(w, outfit, ctx, outfitFormality) })).sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (best && best.score >= 0.45) return { item: best.w, score: best.score, reason: watchReason(best.w, outfit, ctx, best.strapFit) };
  const ideal = ctx.occasion === "sports" ? "a smartwatch or digital watch" : outfitFormality >= 3.8 ? "a slim dress watch on a leather strap matching your shoes" : "a versatile steel field or diver watch";
  return { item: null, score: 0, suggestion: { text: watches.length ? `For this look, ${ideal} would work better than your current watches.` : `Add a watch — ${ideal} would finish this look.` } };
}

// ─── Other accessories ─────────────────────────────────────────────────────────

export function scoreAccessory(acc, outfit, ctx, gender) {
  const sub = acc.category?.sub;
  const bottomSub = outfit.bottom?.category?.sub;
  const formal = ["office", "interview", "wedding"].includes(ctx.occasion);
  let s = 0.3;
  switch (sub) {
    case "sunglasses":
      s = ctx.sunny && !ctx.evening ? (["casual", "college", "travel", "date"].includes(ctx.occasion) ? 0.9 : 0.45) : 0.1;
      break;
    case "belt":
      s = ["trousers", "chinos", "jeans"].includes(bottomSub) && (formal || ctx.occasion === "date") ? 0.85 : 0.4;
      if (outfit.footwear && leatherFamily(acc.color?.[0]) === leatherFamily(outfit.footwear.color?.[0])) s += 0.1;
      break;
    case "tie":
      s = ["interview", "wedding"].includes(ctx.occasion) && ["formal shirt", "shirt"].includes(outfit.top?.category?.sub) ? 0.9 : 0.1;
      break;
    case "backpack":
      s = ["college", "travel"].includes(ctx.occasion) ? 0.85 : 0.2;
      break;
    case "handbag":
    case "tote bag":
      s = ["office", "party", "date", "wedding", "festive"].includes(ctx.occasion) ? 0.8 : ctx.occasion === "sports" ? 0.05 : 0.55;
      break;
    case "cap":
      s = ["sports", "casual", "travel"].includes(ctx.occasion) && ctx.sunny ? 0.75 : 0.15;
      break;
    case "scarf":
      s = ctx.temp <= 14 ? 0.85 : 0.15;
      break;
    case "necklace":
    case "earrings":
    case "bracelet":
      s = ["party", "date", "wedding", "festive"].includes(ctx.occasion) ? 0.82 : 0.4;
      break;
    default:
      s = 0.35;
  }
  const torso = outfit.onepiece || outfit.top;
  if (torso && acc.color?.[0]) s = 0.8 * s + 0.2 * pairHarmony(acc.color[0], torso.color?.[0] || "gray");
  if (gender === "male" && ["earrings", "handbag"].includes(sub)) s *= 0.9;
  return clamp01(s);
}

export function pickAccessories(accessories, outfit, ctx, gender, max = 2) {
  const ranked = accessories
    .map((a) => ({ a, s: scoreAccessory(a, outfit, ctx, gender) }))
    .filter((r) => r.s >= 0.62)
    .sort((x, y) => y.s - x.s);
  const chosen = [];
  for (const r of ranked) {
    if (chosen.length >= max) break;
    if (chosen.some((c) => c.category?.sub === r.a.category?.sub)) continue;
    chosen.push(r.a);
  }
  return chosen;
}

export function isLightColor(name) {
  return colorInfo(name).light > 0.8;
}
