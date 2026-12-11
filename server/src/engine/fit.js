import { colorInfo } from "../../../shared/colors.js";
import { subMeta } from "../../../shared/taxonomy.js";
import { clamp01, idealLowerWarmth, idealUpperWarmth } from "./context.js";

const AFFINITY = {
  casual: ["casual", "streetwear", "minimalist", "boho", "smart-casual"],
  college: ["casual", "streetwear", "minimalist", "smart-casual", "sporty"],
  office: ["office", "smart-casual", "formal", "minimalist"],
  interview: ["formal", "office"],
  date: ["smart-casual", "party", "minimalist", "streetwear"],
  party: ["party", "streetwear", "smart-casual"],
  wedding: ["formal", "ethnic", "festive"],
  festive: ["ethnic", "festive"],
  sports: ["sporty"],
  travel: ["casual", "sporty", "minimalist"],
};

// Hand-tuned overrides where formality alone gives the wrong answer (0 = never, 1 = perfect).
const SUB_RULES = {
  office: { hoodie: 0.1, sweatshirt: 0.15, "graphic tee": 0.05, "t-shirt": 0.35, "tank top": 0, "crop top": 0.05, shorts: 0, "cargo pants": 0.15, joggers: 0.05, leggings: 0.1, "sports shoes": 0.1, sandals: 0.1, "puffer jacket": 0.4, lehenga: 0.05, sherwani: 0.05, juttis: 0.4, kolhapuris: 0.3 },
  interview: { hoodie: 0, sweatshirt: 0, "graphic tee": 0, "t-shirt": 0.1, polo: 0.35, "tank top": 0, "crop top": 0, shorts: 0, jeans: 0.3, "cargo pants": 0, joggers: 0, sneakers: 0.25, "sports shoes": 0, sandals: 0, "denim jacket": 0.15, "bomber jacket": 0.2, lehenga: 0, sherwani: 0.1, juttis: 0.2, kolhapuris: 0.1, "formal shirt": 1, blazer: 1, trousers: 1, "formal shoes": 1 },
  wedding: { hoodie: 0, sweatshirt: 0, "t-shirt": 0.1, "graphic tee": 0, "tank top": 0, shorts: 0, joggers: 0, "cargo pants": 0.05, sneakers: 0.25, "sports shoes": 0, kurta: 1, sherwani: 1, saree: 1, lehenga: 1, juttis: 1, "nehru jacket": 1, blazer: 0.95, "formal shirt": 0.62, shirt: 0.45, blouse: 0.5, trousers: 0.72 },
  festive: { kurta: 1, kurti: 1, saree: 1, lehenga: 1, sherwani: 1, churidar: 1, palazzo: 0.85, juttis: 1, kolhapuris: 0.9, "nehru jacket": 1, hoodie: 0.1, joggers: 0.05, shorts: 0, "graphic tee": 0.1, "sports shoes": 0.05 },
  sports: { "sports shoes": 1, sneakers: 0.7, joggers: 1, shorts: 1, leggings: 1, "t-shirt": 0.9, "tank top": 1, hoodie: 0.75, "formal shoes": 0, heels: 0, loafers: 0, trousers: 0.05, chinos: 0.1, jeans: 0.15, blazer: 0, saree: 0, lehenga: 0, kurta: 0.1, "formal shirt": 0, blouse: 0.05 },
  college: { "formal shoes": 0.45, blazer: 0.45, heels: 0.35, saree: 0.45, lehenga: 0.05, sherwani: 0.05, "bodycon dress": 0.4 },
  casual: { blazer: 0.5, "formal shoes": 0.35, heels: 0.45, lehenga: 0.05, sherwani: 0.05, saree: 0.4, "formal shirt": 0.55 },
  travel: { heels: 0.1, "formal shoes": 0.2, saree: 0.2, lehenga: 0, sherwani: 0, blazer: 0.4, sneakers: 1, joggers: 0.9, "bodycon dress": 0.2 },
  date: { joggers: 0.2, "sports shoes": 0.2, hoodie: 0.45, "tank top": 0.35, shorts: 0.35, "cargo pants": 0.5 },
  party: { joggers: 0.2, "sports shoes": 0.2, "formal shirt": 0.6, "tank top": 0.4 },
};

export function occasionFit(item, ctx) {
  const sub = item.category?.sub;
  const formality = Number(item.formality) || subMeta(sub)?.formality || 2;
  const base = clamp01(1 - Math.abs(formality - ctx.targetFormality) / 3.2);
  const tags = item.style || [];
  const tagBonus = tags.some((t) => AFFINITY[ctx.occasion]?.includes(t)) ? 0.15 : 0;
  let fit = clamp01(base + tagBonus);
  const rule = SUB_RULES[ctx.occasion]?.[sub];
  if (rule !== undefined) fit = clamp01(0.7 * rule + 0.3 * fit);
  if (["office", "interview", "wedding"].includes(ctx.occasion) && ["graphic", "printed"].includes(item.pattern)) fit *= 0.7;
  // Formality alone would let office trousers "win" Diwali — festive dressing needs ethnic or festive pieces.
  const main = item.category?.main;
  if (ctx.occasion === "festive" && ["top", "bottom", "onepiece"].includes(main) && !tags.some((t) => ["ethnic", "festive"].includes(t))) {
    fit = Math.min(fit, tags.includes("party") ? 0.74 : 0.6);
  }
  if (ctx.occasion === "wedding" && ["top", "bottom", "onepiece"].includes(main) && !tags.some((t) => ["ethnic", "festive", "formal"].includes(t))) fit = Math.min(fit, 0.55);
  return fit;
}

function seasonFit(item, ctx) {
  const seasons = (item.season || []).map((s) => String(s).toLowerCase());
  if (!seasons.length || seasons.includes("all")) return 0.8;
  if (seasons.includes(ctx.season) || (ctx.season === "autumn" && seasons.includes("fall"))) return 1;
  const opposite = (ctx.season === "summer" && seasons.every((s) => s === "winter")) || (ctx.season === "winter" && seasons.every((s) => s === "summer"));
  return opposite ? 0.2 : 0.55;
}

const warmthOf = (item) => (item ? subMeta(item.category?.sub)?.warmth ?? 1.5 : 0);

/** Per-item weather fit used for pre-filtering (before we know the full outfit). */
export function itemWeatherFit(item, ctx) {
  const main = item.category?.main;
  const sub = item.category?.sub;
  const w = warmthOf(item);
  let fit = 0.8;
  if (main === "top" || main === "onepiece") fit = clamp01(1 - Math.max(0, w - idealUpperWarmth(ctx.temp) - 0.3) / 2.5 - Math.max(0, idealUpperWarmth(ctx.temp) - w - 2.2) / 3);
  if (main === "bottom") fit = clamp01(1 - Math.abs(w - idealLowerWarmth(ctx.temp)) / 2.4);
  if (main === "outerwear") fit = clamp01(1 - Math.abs(w - Math.max(0, idealUpperWarmth(ctx.temp) - 1.2)) / 3);
  if (main === "footwear") {
    if (sub === "sandals" || sub === "kolhapuris") fit = ctx.temp >= 24 && !ctx.rain ? 1 : ctx.rain ? 0.25 : 0.35;
    else if (sub === "boots") fit = ctx.temp <= 18 || ctx.rain ? 1 : ctx.temp >= 30 ? 0.3 : 0.6;
    else if (sub === "juttis") fit = ctx.rain ? 0.2 : 0.85;
    else fit = 0.85;
    if (ctx.rain && subMeta(sub)?.rainOk) fit = clamp01(fit + 0.15);
    if (ctx.rain && /canvas|suede/.test(String(item.name || "").toLowerCase())) fit *= 0.6;
  }
  return clamp01(0.75 * fit + 0.25 * seasonFit(item, ctx));
}

/** Weather fit of a complete outfit, accounting for layering. */
export function outfitWeatherFit(o, ctx) {
  const torso = o.onepiece || o.top;
  const upper = warmthOf(torso) + warmthOf(o.outerwear) * 0.8;
  const upperFit = clamp01(1 - Math.abs(upper - idealUpperWarmth(ctx.temp)) / 2.6);
  const lowerItem = o.onepiece || o.bottom;
  const lowerFit = o.onepiece ? clamp01(1 - Math.abs(warmthOf(o.onepiece) - idealLowerWarmth(ctx.temp)) / 2.6) : clamp01(1 - Math.abs(warmthOf(lowerItem) - idealLowerWarmth(ctx.temp)) / 2.4);
  const shoeFit = o.footwear ? itemWeatherFit(o.footwear, ctx) : 0.5;
  const pieces = [torso, o.bottom, o.outerwear, o.footwear].filter(Boolean);
  const seasonAvg = pieces.reduce((a, p) => a + seasonFit(p, ctx), 0) / (pieces.length || 1);
  let score = 0.5 * upperFit + 0.17 * lowerFit + 0.18 * shoeFit + 0.15 * seasonAvg;
  if (ctx.rain) {
    if (o.outerwear && subMeta(o.outerwear.category?.sub)?.rainOk) score += 0.08;
    const lightBottom = colorInfo(o.bottom?.color?.[0] || "").light > 0.8;
    if (lightBottom) score -= 0.06;
  }
  return clamp01(score);
}

export const itemPrefilterScore = (item, ctx) => 0.55 * occasionFit(item, ctx) + 0.45 * itemWeatherFit(item, ctx);
export { warmthOf };
