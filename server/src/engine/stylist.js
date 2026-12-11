import { itemLabel } from "../../../shared/taxonomy.js";
import { geminiEnabled, geminiJson } from "../lib/gemini.js";
import { conditionPhrase } from "./context.js";

const clampWords = (s, n) => String(s || "").trim().split(/\s+/).slice(0, n).join(" ");

function summarise(outfit) {
  const i = outfit.items;
  return {
    pieces: [i.onepiece, i.top, i.bottom, i.outerwear, i.footwear, i.watch, i.perfume, ...(i.accessories || [])].filter(Boolean).map(itemLabel),
    match: outfit.match,
    engineNotes: outfit.reasons,
    grooming: [outfit.grooming?.hair?.name, outfit.grooming?.beard?.name].filter(Boolean).join(" + ") || undefined,
  };
}

function groomingLine(outfit, ctx) {
  const g = outfit?.grooming;
  if (!g?.hair && !g?.beard) return null;
  const humid = ctx.rain || ctx.temp >= 30 || ctx.humidity >= 75;
  const hair = g.hair ? `Hair: ${g.hair.name.toLowerCase()}${humid && !g.hair.tie ? " with a matte, humidity-proof clay" : ""}.` : "";
  const beard = g.beard ? (g.beard.id === "none" ? " Shave clean." : ` Beard: ${g.beard.name.toLowerCase()}${g.beard.mm ? ` at ~${g.beard.mm} mm` : ""}.`) : "";
  return `${hair}${beard}`.trim();
}

export function localStylist(outfits, ctx, user) {
  const t = Math.round(ctx.temp);
  const rankings = outfits.map((o, index) => ({
    index,
    verdict: index === 0 ? "best" : o.match >= 70 ? "good" : "pass",
    reason: clampWords(o.reasons[0] || `Works for ${ctx.occasionNoun} at ${t}°C.`, 22),
  }));
  const best = outfits[0];
  const tips = [
    ctx.temp >= 30
      ? "Choose cotton or linen and lighter colours — they reflect heat."
      : ctx.temp <= 14
        ? "Layer thin over thick: base tee, knit, then your jacket."
        : "A light layer you can take off keeps you comfortable all day.",
    best?.notes?.perfumeTip ? `Scent: ${best.notes.perfumeTip}` : "Match leather: belt, watch strap and shoes in the same colour family.",
    groomingLine(best, ctx) || (ctx.rain ? "Monsoon tip: skip suede and white bottoms today." : "Tuck or half-tuck tops with structured bottoms for a sharper shape."),
  ];
  return {
    engine: "local",
    bestIndex: 0,
    rankings,
    explanation: best
      ? `For ${ctx.occasionNoun} in ${ctx.city || "your city"} at ${t}°C with ${conditionPhrase(ctx.condition)}, look 1 is your strongest option (${best.match}% match). ${best.reasons.slice(0, 2).join(" ")}`
      : "Add a few more pieces to unlock recommendations.",
    tips,
    weatherAlternative:
      ctx.temp >= 28
        ? `If it climbs past ${t + 3}°C, drop any layer and switch to open, breathable shoes.`
        : ctx.temp <= 16
          ? `If it drops below ${t - 3}°C, swap to your warmest coat and closed shoes.`
          : ctx.rain
            ? "If the rain gets heavier, choose boots or leather shoes and a water-resistant layer."
            : "If evening gets cooler, carry a light jacket or overshirt.",
  };
}

export async function stylistAdvice(outfits, ctx, user) {
  if (!outfits.length) return localStylist(outfits, ctx, user);
  if (!geminiEnabled()) return localStylist(outfits, ctx, user);
  try {
    const prompt = `You are StyleSync, a sharp, friendly personal stylist for Indian college students and young professionals.
Context: ${ctx.occasionLabel} in ${ctx.city || "the user's city"}, ${Math.round(ctx.temp)}°C, ${ctx.condition}, ${ctx.time}.
User: ${user?.gender || "unspecified"} ${user?.bodyType ? `, body type ${user.bodyType}` : ""}${user?.avatar?.hairName ? `, hairstyle ${user.avatar.hairName}` : ""}${user?.avatar?.beardName ? `, beard ${user.avatar.beardName}` : ""}${user?.grooming?.hairLength !== undefined ? `, current hair length ${user.grooming.hairLength} cm` : ""}${user?.grooming?.beardLength !== undefined && user?.gender !== "female" ? `, beard length ${user.grooming.beardLength} mm` : ""}.
Each outfit carries a suggested hair/beard styling achievable from the user's current length — keep the grooming tip consistent with it.
Ranked outfits from the matching engine (index matters): ${JSON.stringify(outfits.map(summarise))}

Return STRICT JSON:
{
  "bestIndex": number,
  "rankings": [{ "index": number, "verdict": "best"|"good"|"pass", "reason": string (max 20 words, mention temperature or occasion) }],
  "explanation": string (max 2 sentences, mention ${Math.round(ctx.temp)}°C),
  "tips": [3 distinct actionable tips, max 16 words each — one about the watch/perfume, one about grooming],
  "weatherAlternative": string (1 sentence)
}
Exactly one "best". rankings length must equal ${outfits.length}.`;
    // The looks are already ranked locally; Gemini only polishes the write-up, so don't keep the user waiting on it.
    const out = await geminiJson(prompt, [], { fast: true, timeoutMs: 12000, attemptMs: 8000 });
    const rankings = outfits.map((_, i) => {
      const r = (out.rankings || []).find((x) => Number(x.index) === i) || {};
      return { index: i, verdict: ["best", "good", "pass"].includes(r.verdict) ? r.verdict : "good", reason: clampWords(r.reason || outfits[i].reasons[0], 24) };
    });
    let bestIndex = Number.isInteger(out.bestIndex) && out.bestIndex < outfits.length ? out.bestIndex : 0;
    rankings.forEach((r) => {
      if (r.verdict === "best" && r.index !== bestIndex) r.verdict = "good";
    });
    rankings[bestIndex].verdict = "best";
    return {
      engine: "gemini",
      bestIndex,
      rankings,
      explanation: clampWords(out.explanation, 45),
      tips: (out.tips || []).slice(0, 3).map((t) => clampWords(t, 20)),
      weatherAlternative: clampWords(out.weatherAlternative, 26),
    };
  } catch (e) {
    console.warn(`[stylist] the local stylist wrote this one (${e.message})`);
    return localStylist(outfits, ctx, user);
  }
}
