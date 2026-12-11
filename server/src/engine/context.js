import { OCCASIONS } from "../../../shared/taxonomy.js";

export const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function buildContext({ weather, occasion = "casual", time = "day" }) {
  const temp = typeof weather?.temp === "number" ? weather.temp : 24;
  const condition = String(weather?.condition || "Clear").toLowerCase();
  const rain = /rain|drizzle|thunder|shower/.test(condition);
  const snow = /snow|sleet/.test(condition);
  const sunny = /clear|sun/.test(condition) && weather?.isDay !== false;
  const occ = OCCASIONS.find((o) => o.id === occasion) || OCCASIONS[0];
  const evening = time === "evening" || time === "night";
  const season = rain ? "monsoon" : temp >= 28 ? "summer" : temp >= 20 ? "spring" : temp >= 12 ? "autumn" : "winter";
  return {
    temp,
    feelsLike: typeof weather?.feelsLike === "number" ? weather.feelsLike : temp,
    condition,
    rain,
    snow,
    sunny,
    season,
    evening,
    time: evening ? "evening" : "day",
    occasion: occ.id,
    occasionLabel: occ.label,
    occasionShort: occ.short,
    occasionNoun: occ.noun,
    targetFormality: occ.formality,
    city: weather?.city || "",
  };
}

const CONDITION_PHRASES = [
  [/thunder/, "thunderstorms"],
  [/drizzle/, "drizzle"],
  [/rain|shower/, "rain"],
  [/snow|sleet/, "snow"],
  [/cloud|overcast/, "cloudy skies"],
  [/clear|sun/, "clear skies"],
  [/haze|mist|fog|smoke|dust/, "hazy air"],
];

export function conditionPhrase(condition) {
  const c = String(condition || "").toLowerCase();
  for (const [re, phrase] of CONDITION_PHRASES) if (re.test(c)) return phrase;
  return c || "today's weather";
}

/** Ideal combined upper-body warmth (top + layer) for a temperature. */
export const idealUpperWarmth = (temp) => Math.max(0.4, Math.min(4.2, 0.5 + (32 - temp) * 0.13));
export const idealLowerWarmth = (temp) => Math.max(0.4, Math.min(2.6, 0.5 + (30 - temp) * 0.09));
