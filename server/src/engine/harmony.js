import { colorInfo } from "../../../shared/colors.js";
import { clamp01 } from "./context.js";

const hueDiff = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

const DARK_NEUTRALS = new Set(["black", "navy", "charcoal", "chocolate", "gunmetal"]);
// Zari, juttis and jewellery — metallics behave like neutrals next to almost any colour.
const METALLICS = new Set(["gold", "silver", "rose gold", "gunmetal"]);

/** Colour-theory score for two colour names: 0 (clash) .. 1 (great). */
export function pairHarmony(nameA, nameB) {
  const a = colorInfo(nameA);
  const b = colorInfo(nameB);
  if (a.name === "multicolor" || b.name === "multicolor") return 0.66;
  if (METALLICS.has(a.name) || METALLICS.has(b.name)) return a.name === b.name ? 0.8 : 0.88;
  if (a.neutral && b.neutral) {
    if (a.name === b.name) return a.name === "black" || a.name === "white" ? 0.8 : 0.74;
    if (DARK_NEUTRALS.has(a.name) && DARK_NEUTRALS.has(b.name)) return 0.6;
    return 0.92;
  }
  if (a.neutral || b.neutral) {
    const n = a.neutral ? a : b;
    const c = a.neutral ? b : a;
    // Earthy neutrals sit better with warm colours, cool greys with cool colours.
    const warmNeutral = ["beige", "tan", "camel", "khaki", "brown", "cream", "olive", "chocolate"].includes(n.name);
    const warmColour = c.hue < 70 || c.hue > 330;
    return warmNeutral === warmColour ? 0.9 : 0.84;
  }
  const dh = hueDiff(a.hue, b.hue);
  let s;
  if (dh < 14) s = 0.8;
  else if (dh < 45) s = 0.76;
  else if (dh < 75) s = 0.62;
  else if (dh > 150) s = 0.72;
  else if (dh >= 105 && dh <= 135) s = 0.6;
  else if (dh > 135) s = 0.56;
  else s = 0.42;
  if (a.sat > 0.6 && b.sat > 0.6 && dh > 14) s -= 0.08;
  return clamp01(s);
}

const isBold = (c) => !colorInfo(c).neutral && !METALLICS.has(c);
const primary = (item) => (Array.isArray(item?.color) && item.color[0]) || "gray";

/** Weighted colour score for the visible garments of an outfit. */
export function outfitHarmony(o) {
  const torso = o.onepiece || o.top;
  const pairs = [
    [torso, o.bottom, 2],
    [o.outerwear, torso, 1.5],
    [o.outerwear, o.bottom, 1],
    [o.footwear, o.bottom || o.onepiece, 1],
    [o.footwear, torso, 0.6],
    [o.footwear, o.outerwear, 0.5],
  ].filter(([a, b]) => a && b);
  if (!pairs.length) return 0.7;
  let total = 0;
  let w = 0;
  for (const [a, b, weight] of pairs) {
    total += pairHarmony(primary(a), primary(b)) * weight;
    w += weight;
  }
  let score = total / w;
  const pieces = [torso, o.bottom, o.outerwear, o.footwear].filter(Boolean);
  const bold = [...new Set(pieces.map(primary).filter(isBold))];
  if (bold.length > 2) score -= 0.12 * (bold.length - 2);
  if (bold.length === 1 && pieces.length >= 3) score += 0.04;
  return clamp01(score);
}

/** One human sentence about the colours of an outfit, consistent with its harmony score. */
export function colorReason(o, score) {
  const torso = o.onepiece || o.top;
  const pieces = [torso, o.bottom, o.outerwear, o.footwear].filter(Boolean);
  const names = pieces.map(primary);
  const bold = [...new Set(names.filter(isBold))];
  const metal = names.find((c) => METALLICS.has(c));
  const a = primary(torso);
  const b = o.bottom ? primary(o.bottom) : null;
  if (score < 0.68) return bold.length >= 2 ? `Bold ${bold.slice(0, 2).join(" + ")} mix — own it with confident styling.` : "Unusual colour pairing — keep accessories minimal.";
  if (!bold.length) {
    if (b && a === b) return `Tonal ${a} look — one colour head to toe reads polished.`;
    return b ? `Clean neutral palette — ${a} and ${b} always work together.` : `Clean neutral palette built around ${a}.`;
  }
  if (bold.length === 1 && metal) return `${cap(bold[0])} with ${metal} accents — a rich, classic pairing.`;
  if (bold.length === 1) return `${cap(bold[0])} pops against a neutral base — easy to pull off.`;
  if (score >= 0.8) return `${cap(bold[0])} and ${bold[1]} are a harmonious colour pairing.`;
  return `Balanced ${bold.slice(0, 2).join(" and ")} colour story.`;
}

const cap = (s) => String(s).replace(/^\w/, (c) => c.toUpperCase());

export function describePalette(o) {
  const pieces = [o.onepiece || o.top, o.bottom, o.outerwear, o.footwear].filter(Boolean);
  const names = pieces.map(primary);
  const bold = names.filter(isBold);
  const uniq = [...new Set(names)];
  if (!bold.length) return uniq.length <= 2 ? "tonal neutral palette" : "clean neutral palette";
  if (bold.length === 1) return `neutral base with a ${bold[0]} accent`;
  return `${[...new Set(bold)].slice(0, 2).join(" and ")} colour story`;
}
