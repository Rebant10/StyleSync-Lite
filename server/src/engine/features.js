import { colorInfo } from "../../../shared/colors.js";
import { subMeta } from "../../../shared/taxonomy.js";
import { clamp01 } from "./context.js";
import { occasionFit, outfitWeatherFit } from "./fit.js";
import { outfitHarmony } from "./harmony.js";

export const BASE_WEIGHTS = { color: 0.27, occasion: 0.27, weather: 0.22, formality: 0.1, style: 0.08, fresh: 0.06 };

export const FEATURE_LABELS = [
  ["color", "Colour harmony"],
  ["occasion", "Occasion fit"],
  ["weather", "Weather fit"],
  ["formality", "Formality balance"],
  ["style", "Style coherence"],
  ["fresh", "Not worn recently"],
  ["contrast", "High-contrast pairings"],
  ["neutral", "Neutral palettes"],
  ["bold", "Bold colours"],
  ["layered", "Layered looks"],
  ["patterned", "Patterns & prints"],
  ["minimal", "Minimalist pieces"],
  ["street", "Streetwear"],
  ["formal", "Formal / office pieces"],
  ["sporty", "Sporty pieces"],
  ["ethnic", "Ethnic & festive wear"],
  ["tonal", "Tonal / monochrome looks"],
  ["dark", "Dark palettes"],
];

export const mainPieces = (o) => [o.onepiece || o.top, o.bottom, o.outerwear, o.footwear].filter(Boolean);

function formalityCoherence(pieces) {
  const f = pieces.map((p) => Number(p.formality) || subMeta(p.category?.sub)?.formality || 2);
  const mean = f.reduce((a, b) => a + b, 0) / f.length;
  const sd = Math.sqrt(f.reduce((a, b) => a + (b - mean) ** 2, 0) / f.length);
  return { score: clamp01(1 - sd / 1.6), mean };
}

function cosine(a, b) {
  if (!a?.length || a.length !== b?.length) return null;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : null;
}

function styleCoherence(pieces) {
  let total = 0, n = 0, emb = 0, en = 0;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = new Set(pieces[i].style || []);
      const b = new Set(pieces[j].style || []);
      if (a.size && b.size) {
        const inter = [...a].filter((t) => b.has(t)).length;
        total += inter / new Set([...a, ...b]).size;
        n++;
      }
      const c = cosine(pieces[i].embedding, pieces[j].embedding);
      if (c !== null) {
        emb += clamp01((c - 0.55) / 0.35);
        en++;
      }
    }
  }
  const tags = n ? clamp01(0.35 + total / n) : 0.6;
  return en ? 0.5 * tags + 0.5 * (emb / en) : tags;
}

function freshness(pieces, now = Date.now()) {
  const vals = pieces.map((p) => {
    if (!p.lastWornAt) return 1;
    const days = (now - new Date(p.lastWornAt).getTime()) / 86400000;
    return days < 1 ? 0.2 : days < 3 ? 0.55 : days < 7 ? 0.8 : 1;
  });
  return vals.reduce((a, b) => a + b, 0) / (vals.length || 1);
}

const tagShare = (pieces, tags) => pieces.filter((p) => (p.style || []).some((t) => tags.includes(t))).length / (pieces.length || 1);

/** Compute the explainable breakdown and the 18-dim feature vector for an outfit. */
export function outfitFeatures(o, ctx) {
  const pieces = mainPieces(o);
  const torso = o.onepiece || o.top;
  const occWeights = [
    [torso, 0.38],
    [o.bottom, 0.25],
    [o.footwear, 0.25],
    [o.outerwear, 0.12],
  ].filter(([p]) => p);
  const occW = occWeights.reduce((a, [, w]) => a + w, 0);
  const occasion = occWeights.reduce((a, [p, w]) => a + occasionFit(p, ctx) * w, 0) / (occW || 1);
  const { score: formality, mean: formalityMean } = formalityCoherence(pieces);

  const breakdown = {
    color: outfitHarmony(o),
    occasion: o.footwear ? occasion : occasion * 0.85,
    weather: outfitWeatherFit(o, ctx),
    formality,
    style: styleCoherence(pieces),
    fresh: freshness(pieces),
  };

  const infos = pieces.map((p) => colorInfo(p.color?.[0] || "gray"));
  const topL = colorInfo((o.outerwear || torso)?.color?.[0] || "gray").light;
  const botL = colorInfo((o.bottom || o.onepiece)?.color?.[0] || "gray").light;
  const nonNeutral = infos.filter((c) => !c.neutral);
  const hues = nonNeutral.map((c) => c.hue);
  const tonal = infos.every((c) => c.neutral) ? new Set(infos.map((c) => c.name)).size <= 2 : hues.length && Math.max(...hues) - Math.min(...hues) < 25;

  const prefs = {
    contrast: clamp01(Math.abs(topL - botL) / 0.7),
    neutral: infos.filter((c) => c.neutral).length / (infos.length || 1),
    bold: nonNeutral.length ? Math.max(...nonNeutral.map((c) => c.sat)) : 0,
    layered: o.outerwear ? 1 : 0,
    patterned: pieces.filter((p) => p.pattern && !["solid", "denim"].includes(p.pattern)).length / (pieces.length || 1),
    minimal: tagShare(pieces, ["minimalist"]),
    street: tagShare(pieces, ["streetwear"]),
    formal: tagShare(pieces, ["formal", "office"]),
    sporty: tagShare(pieces, ["sporty"]),
    ethnic: tagShare(pieces, ["ethnic", "festive"]),
    tonal: tonal ? 1 : 0,
    dark: 1 - infos.reduce((a, c) => a + c.light, 0) / (infos.length || 1),
  };

  const base = Object.entries(BASE_WEIGHTS).reduce((a, [k, w]) => a + breakdown[k] * w, 0);
  const vector = FEATURE_LABELS.map(([key]) => (key in breakdown ? breakdown[key] : prefs[key]));
  return { breakdown, prefs, base, vector, formalityMean };
}
