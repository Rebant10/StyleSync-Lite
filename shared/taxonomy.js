// Wardrobe taxonomy shared by client and server.
// warmth: 0 (barely there) .. 4 (heavy winter layer). formality: 1 (gym) .. 5 (black tie).
import { colorInfo } from "./colors.js";

export const CATEGORIES = [
  { id: "top", label: "Tops", singular: "Top" },
  { id: "bottom", label: "Bottoms", singular: "Bottom" },
  { id: "onepiece", label: "Dresses & Ethnic", singular: "One-piece" },
  { id: "outerwear", label: "Outerwear", singular: "Layer" },
  { id: "footwear", label: "Footwear", singular: "Shoes" },
  { id: "watch", label: "Watches", singular: "Watch" },
  { id: "perfume", label: "Perfumes", singular: "Perfume" },
  { id: "accessory", label: "Accessories", singular: "Accessory" },
];

export const CORE_CATEGORIES = ["top", "bottom", "footwear", "outerwear", "watch", "perfume", "accessory"];

export const SUBS = {
  // tops
  "t-shirt": { main: "top", formality: 1, warmth: 1, style: ["casual"] },
  "graphic tee": { main: "top", formality: 1, warmth: 1, style: ["casual", "streetwear"] },
  polo: { main: "top", formality: 2, warmth: 1, style: ["casual", "smart-casual"] },
  shirt: { main: "top", formality: 3, warmth: 1.5, style: ["smart-casual", "office"] },
  "formal shirt": { main: "top", formality: 4, warmth: 1.5, style: ["formal", "office"] },
  "linen shirt": { main: "top", formality: 2.5, warmth: 0.8, style: ["smart-casual"] },
  blouse: { main: "top", formality: 3, warmth: 1.2, style: ["smart-casual", "office"] },
  "tank top": { main: "top", formality: 1, warmth: 0.4, style: ["casual", "sporty"] },
  "crop top": { main: "top", formality: 1.5, warmth: 0.6, style: ["casual", "party"] },
  hoodie: { main: "top", formality: 1, warmth: 2.8, style: ["casual", "streetwear"] },
  sweatshirt: { main: "top", formality: 1.2, warmth: 2.5, style: ["casual", "streetwear"] },
  sweater: { main: "top", formality: 2.5, warmth: 3, style: ["smart-casual", "minimalist"] },
  turtleneck: { main: "top", formality: 3, warmth: 3, style: ["minimalist", "smart-casual"] },
  kurta: { main: "top", formality: 3.5, warmth: 1.3, style: ["ethnic", "festive"] },
  kurti: { main: "top", formality: 3, warmth: 1.2, style: ["ethnic"] },
  // bottoms
  jeans: { main: "bottom", formality: 2, warmth: 2, style: ["casual", "streetwear"] },
  trousers: { main: "bottom", formality: 4, warmth: 2, style: ["formal", "office"] },
  chinos: { main: "bottom", formality: 3, warmth: 1.8, style: ["smart-casual", "office"] },
  joggers: { main: "bottom", formality: 1, warmth: 2, style: ["sporty", "casual"] },
  "cargo pants": { main: "bottom", formality: 1.5, warmth: 2, style: ["streetwear", "casual"] },
  shorts: { main: "bottom", formality: 1, warmth: 0.5, style: ["casual", "sporty"] },
  skirt: { main: "bottom", formality: 2.5, warmth: 1, style: ["casual", "smart-casual"] },
  "midi skirt": { main: "bottom", formality: 3, warmth: 1.3, style: ["smart-casual", "office"] },
  leggings: { main: "bottom", formality: 1, warmth: 1.5, style: ["sporty", "casual"] },
  "wide-leg pants": { main: "bottom", formality: 3, warmth: 1.6, style: ["smart-casual", "office"] },
  churidar: { main: "bottom", formality: 3.5, warmth: 1.4, style: ["ethnic"] },
  palazzo: { main: "bottom", formality: 2.5, warmth: 1, style: ["ethnic", "casual"] },
  // one-piece
  dress: { main: "onepiece", formality: 3, warmth: 1, style: ["party", "smart-casual"] },
  "maxi dress": { main: "onepiece", formality: 3, warmth: 1.2, style: ["boho", "party"] },
  "bodycon dress": { main: "onepiece", formality: 3.5, warmth: 0.8, style: ["party"] },
  jumpsuit: { main: "onepiece", formality: 3, warmth: 1.5, style: ["smart-casual"] },
  saree: { main: "onepiece", formality: 4.5, warmth: 1.2, style: ["ethnic", "festive"] },
  lehenga: { main: "onepiece", formality: 5, warmth: 1.6, style: ["ethnic", "festive"] },
  sherwani: { main: "onepiece", formality: 5, warmth: 2.5, style: ["ethnic", "festive"] },
  "co-ord set": { main: "onepiece", formality: 2.5, warmth: 1.4, style: ["casual", "streetwear"] },
  // outerwear
  jacket: { main: "outerwear", formality: 2.5, warmth: 2.5, style: ["casual"] },
  "denim jacket": { main: "outerwear", formality: 2, warmth: 2.2, style: ["casual", "streetwear"] },
  "bomber jacket": { main: "outerwear", formality: 2, warmth: 2.6, style: ["streetwear", "casual"] },
  "leather jacket": { main: "outerwear", formality: 2.8, warmth: 2.8, style: ["streetwear", "party"], rainOk: true },
  blazer: { main: "outerwear", formality: 4.5, warmth: 2, style: ["formal", "office"] },
  coat: { main: "outerwear", formality: 4, warmth: 3.8, style: ["formal", "minimalist"] },
  "trench coat": { main: "outerwear", formality: 3.8, warmth: 2.8, style: ["minimalist", "office"], rainOk: true },
  "puffer jacket": { main: "outerwear", formality: 1.5, warmth: 4, style: ["casual", "streetwear"], rainOk: true },
  cardigan: { main: "outerwear", formality: 2.5, warmth: 2, style: ["minimalist", "smart-casual"] },
  "nehru jacket": { main: "outerwear", formality: 4, warmth: 1.6, style: ["ethnic", "festive"] },
  raincoat: { main: "outerwear", formality: 1.5, warmth: 1.5, style: ["casual"], rainOk: true },
  // footwear
  sneakers: { main: "footwear", formality: 2, warmth: 2, style: ["casual", "streetwear"] },
  "sports shoes": { main: "footwear", formality: 1, warmth: 2, style: ["sporty"] },
  "formal shoes": { main: "footwear", formality: 5, warmth: 2, style: ["formal", "office"], rainOk: true },
  loafers: { main: "footwear", formality: 3.8, warmth: 1.6, style: ["smart-casual", "office"] },
  boots: { main: "footwear", formality: 3, warmth: 3.2, style: ["casual", "streetwear"], rainOk: true },
  sandals: { main: "footwear", formality: 1, warmth: 0.3, style: ["casual"] },
  heels: { main: "footwear", formality: 4.5, warmth: 1, style: ["party", "formal"] },
  flats: { main: "footwear", formality: 2.5, warmth: 1, style: ["casual", "smart-casual"] },
  juttis: { main: "footwear", formality: 4, warmth: 1, style: ["ethnic", "festive"] },
  kolhapuris: { main: "footwear", formality: 2.5, warmth: 0.4, style: ["ethnic", "casual"] },
  // watches
  "dress watch": { main: "watch", formality: 5, warmth: 0, style: ["formal", "minimalist"] },
  chronograph: { main: "watch", formality: 3.5, warmth: 0, style: ["smart-casual"] },
  "diver watch": { main: "watch", formality: 3, warmth: 0, style: ["casual", "smart-casual"] },
  "field watch": { main: "watch", formality: 2.5, warmth: 0, style: ["casual"] },
  smartwatch: { main: "watch", formality: 1.8, warmth: 0, style: ["sporty", "casual"] },
  "digital watch": { main: "watch", formality: 1.2, warmth: 0, style: ["sporty", "streetwear"] },
  // perfumes
  "eau de parfum": { main: "perfume", formality: 3.5, warmth: 0, style: [] },
  "eau de toilette": { main: "perfume", formality: 3, warmth: 0, style: [] },
  cologne: { main: "perfume", formality: 2.5, warmth: 0, style: [] },
  attar: { main: "perfume", formality: 4, warmth: 0, style: ["ethnic"] },
  "body mist": { main: "perfume", formality: 1.5, warmth: 0, style: [] },
  deodorant: { main: "perfume", formality: 1, warmth: 0, style: ["sporty"] },
  // accessories
  belt: { main: "accessory", formality: 3.5, warmth: 0, style: ["office"] },
  sunglasses: { main: "accessory", formality: 2, warmth: 0, style: ["casual"] },
  cap: { main: "accessory", formality: 1, warmth: 0, style: ["casual", "sporty", "streetwear"] },
  handbag: { main: "accessory", formality: 3.5, warmth: 0, style: ["office", "party"] },
  backpack: { main: "accessory", formality: 1.5, warmth: 0, style: ["casual"] },
  "tote bag": { main: "accessory", formality: 2.5, warmth: 0, style: ["casual", "minimalist"] },
  scarf: { main: "accessory", formality: 3, warmth: 1, style: ["minimalist"] },
  tie: { main: "accessory", formality: 5, warmth: 0, style: ["formal"] },
  bracelet: { main: "accessory", formality: 2.5, warmth: 0, style: ["casual"] },
  necklace: { main: "accessory", formality: 3, warmth: 0, style: ["party"] },
  earrings: { main: "accessory", formality: 3, warmth: 0, style: ["party"] },
};

export function subsFor(main) {
  return Object.entries(SUBS).filter(([, m]) => m.main === main).map(([sub]) => sub);
}

export function subMeta(sub) {
  return SUBS[String(sub || "").toLowerCase()] || null;
}

export const OCCASIONS = [
  { id: "casual", label: "Casual day out", short: "casual", noun: "a casual day out", formality: 2 },
  { id: "college", label: "College", short: "college", noun: "college", formality: 2 },
  { id: "office", label: "Office / internship", short: "office", noun: "the office", formality: 3.6 },
  { id: "interview", label: "Interview / viva", short: "interview", noun: "an interview", formality: 4.4 },
  { id: "date", label: "Date night", short: "date-night", noun: "a date", formality: 3.1 },
  { id: "party", label: "Party", short: "party", noun: "a party", formality: 3.2 },
  { id: "wedding", label: "Wedding", short: "wedding", noun: "a wedding", formality: 4.6 },
  { id: "festive", label: "Festive (Diwali, Eid…)", short: "festive", noun: "a festive day", formality: 4 },
  { id: "sports", label: "Gym / sports", short: "gym", noun: "the gym", formality: 1 },
  { id: "travel", label: "Travel", short: "travel", noun: "travel", formality: 1.8 },
];

export const OCCASION_IDS = OCCASIONS.map((o) => o.id);

export const STYLE_TAGS = [
  "casual", "smart-casual", "formal", "office", "streetwear", "minimalist",
  "sporty", "party", "ethnic", "festive", "boho", "vintage",
];

export const SEASONS = ["summer", "monsoon", "autumn", "winter", "spring"];
export const PATTERNS = ["solid", "striped", "checked", "printed", "graphic", "floral", "denim", "embroidered"];
export const FITS = ["slim", "regular", "relaxed", "oversized"];

export const WATCH_STRAPS = ["leather", "metal", "rubber", "fabric", "silicone"];
export const WATCH_METALS = ["silver", "gold", "rose gold", "black", "gunmetal"];
export const WATCH_DIALS = ["black", "white", "off-white", "navy", "blue", "green", "silver", "gold", "brown", "gray"];

export const PERFUME_FAMILIES = [
  { id: "fresh", label: "Fresh", notes: "clean, soapy, green", heat: 1, evening: 0.2 },
  { id: "citrus", label: "Citrus", notes: "bergamot, lemon, grapefruit", heat: 1, evening: 0.1 },
  { id: "aquatic", label: "Aquatic", notes: "marine, ozonic, cool", heat: 0.95, evening: 0.15 },
  { id: "aromatic", label: "Aromatic", notes: "lavender, sage, mint", heat: 0.7, evening: 0.4 },
  { id: "fruity", label: "Fruity", notes: "apple, pear, berries", heat: 0.75, evening: 0.45 },
  { id: "floral", label: "Floral", notes: "rose, jasmine, peony", heat: 0.6, evening: 0.55 },
  { id: "musky", label: "Musky", notes: "white musk, skin-like", heat: 0.5, evening: 0.6 },
  { id: "woody", label: "Woody", notes: "sandalwood, cedar, vetiver", heat: 0.35, evening: 0.75 },
  { id: "spicy", label: "Spicy", notes: "cardamom, pepper, saffron", heat: 0.2, evening: 0.85 },
  { id: "leather", label: "Leather", notes: "suede, smoke, tobacco", heat: 0.15, evening: 0.9 },
  { id: "oriental", label: "Amber / Oud", notes: "amber, oud, incense", heat: 0.1, evening: 1 },
  { id: "gourmand", label: "Gourmand", notes: "vanilla, tonka, coffee", heat: 0.1, evening: 0.95 },
];

export const PERFUME_INTENSITY = ["light", "moderate", "strong"];

/** Default metadata for a freshly-created item of a given sub type. */
export function defaultsForSub(sub) {
  const m = subMeta(sub);
  if (!m) return { formality: 2, style: ["casual"] };
  return { formality: Math.round(m.formality), style: m.style.slice(0, 2), season: seasonsFor({ category: { main: m.main, sub } }).seasons };
}

// The weather each season stands for — the same bands the stylist reads from the forecast.
export const SEASON_WEATHER = {
  summer: "hot, 28 °C and up",
  monsoon: "rain, humidity, puddles",
  spring: "warm, 20–28 °C",
  autumn: "cool, 12–20 °C",
  winter: "cold, under 12 °C",
};

// How a garment copes with rain: "fast" dries quickly, "slow" soaks up water and stays damp, "drags" has a hem
// that sweeps puddles, "soaks" (shoes) lets water in and stains, "mid" is fine if it's dark enough to hide mud.
const WET = {
  "t-shirt": "fast", "graphic tee": "fast", polo: "fast", shirt: "fast", "formal shirt": "fast", "linen shirt": "fast", blouse: "fast",
  "tank top": "fast", "crop top": "fast", kurta: "fast", kurti: "fast", hoodie: "slow", sweatshirt: "slow", sweater: "slow", turtleneck: "slow",
  jeans: "slow", trousers: "mid", chinos: "mid", joggers: "fast", "cargo pants": "mid", shorts: "fast", skirt: "fast", "midi skirt": "fast",
  leggings: "fast", "wide-leg pants": "drags", churidar: "fast", palazzo: "drags",
  dress: "fast", "maxi dress": "drags", "bodycon dress": "fast", jumpsuit: "mid", saree: "drags", lehenga: "drags", sherwani: "slow", "co-ord set": "fast",
  jacket: "mid", "denim jacket": "slow", "bomber jacket": "mid", "leather jacket": "soaks", blazer: "slow", coat: "slow", "trench coat": "fast",
  "puffer jacket": "mid", cardigan: "slow", "nehru jacket": "slow", raincoat: "fast",
  sneakers: "mid", "sports shoes": "fast", "formal shoes": "soaks", loafers: "soaks", boots: "fast", sandals: "fast", heels: "soaks", flats: "soaks",
  juttis: "soaks", kolhapuris: "soaks",
};

// Fabric words in an item's name or notes that change how warm it is or how it takes rain.
const FABRICS = [
  [/\blinen\b/, { dw: -0.4, wet: "fast", note: "linen breathes" }],
  [/\b(wool|woollen|woolen|tweed|cashmere|merino)\b/, { dw: 0.8, wet: "slow", note: "wool is warm" }],
  [/\b(fleece|thermal|sherpa|quilted|padded|fur)\b/, { dw: 1, wet: "slow", note: "it's insulated" }],
  [/\b(corduroy|velvet)\b/, { dw: 0.6, wet: "slow", note: "the pile fabric is warm" }],
  [/\b(knit|knitted|chunky)\b/, { dw: 0.3 }],
  [/\b(silk|satin|suede|canvas)\b/, { wet: "soaks" }],
  [/\bdenim\b/, { wet: "slow" }],
  [/\b(rubber|pvc|eva|crocs?|floaters?|flip[- ]?flops?|nylon|polyester|dri[- ]?fit|quick[- ]?dry|windcheater|waterproof)\b/, { wet: "fast" }],
  [/\b(chiffon|georgette|mesh)\b/, { dw: -0.2, wet: "fast" }],
];

const WET_WHY = {
  fast: "Dries quickly, so it copes with monsoon showers and the humidity.",
  slow: "Soaks up rain and stays damp in the humidity — not for the monsoon.",
  drags: "The long hem sweeps through puddles — not for the monsoon.",
  soaks: "Lets water in and stains in the rain — not for the monsoon.",
  light: "Light colours show every mud splash — not for the monsoon.",
  mid: "Dark enough to hide splashes — fine for the monsoon.",
  layer: "Not made for rain — wear a raincoat over it in the monsoon.",
  hot: "Shrugs off rain but is far too warm for the humid monsoon.",
};

/**
 * The seasons an item suits and why. Two things decide it:
 *  • warmth — how warm the type is (a tee 1, chinos 1.8, a hoodie 2.8, a coat 3.8), nudged by fabric words like
 *    linen or wool, against what each season's temperatures need;
 *  • rain — whether it dries fast, sweeps puddles, lets water in, or (for bottoms and shoes) is light enough to show mud.
 */
export function seasonsFor(item) {
  const sub = item?.category?.sub;
  const m = subMeta(sub);
  if (!m || ["watch", "perfume", "accessory"].includes(m.main)) return { seasons: ["all"], why: [] };
  const text = `${item.name || ""} ${item.notes || ""}`.toLowerCase().replace(sub, " ");
  let w = m.warmth;
  let wet = WET[sub] || "mid";
  const notes = [];
  for (const [re, f] of FABRICS) {
    if (!re.test(text)) continue;
    w += f.dw || 0;
    if (f.wet) wet = f.wet;
    if (f.note) notes.push(f.note);
  }
  const showsMud = (m.main === "bottom" && sub !== "shorts") || (m.main === "footwear" && sub !== "sandals");
  if (showsMud && (wet === "fast" || wet === "mid") && item.color?.[0] && colorInfo(item.color[0]).light >= 0.72) wet = "light";

  const fits = {};
  const why = [];
  if (m.main === "top") {
    Object.assign(fits, { summer: w <= 1.6, spring: w <= 2.6, autumn: w >= 0.9, winter: w >= 1.5 });
    if (w < 1.5) why.push("Light and breathable for the heat; too light for winter on its own — layer it under a sweater or jacket.");
    else if (w <= 1.6) why.push("Light enough for the heat, and full sleeves work in winter under a sweater or jacket.");
    else why.push(`Too warm for 28 °C+ heat; ${w >= 2.5 ? "warm enough for winter" : "good for cool days"}.`);
  } else if (m.main === "bottom") {
    const denim = sub === "jeans" || /\bdenim\b/.test(text);
    Object.assign(fits, { summer: w <= 2 && !denim, spring: w <= 2.2, autumn: w >= 1, winter: w >= 1.8 });
    if (denim) why.push("Heavy denim is hot above 28 °C; good from spring to winter.");
    else if (w < 1) why.push("For the heat; too bare for cool or cold days.");
    else if (w < 1.8) why.push("Light enough for the heat; too thin for cold winter days.");
    else if (!fits.summer) why.push("Warm enough for winter; too warm for 28 °C+ heat.");
    else why.push("A mid-weight full-length bottom: fine in the heat, warm enough for winter.");
  } else if (m.main === "onepiece") {
    const festive = ["saree", "lehenga", "sherwani"].includes(sub);
    Object.assign(fits, { summer: w < 1.6, spring: w <= 2.6, autumn: w >= 1, winter: w >= 1.5 || festive });
    if (festive) why.push(w < 1.6 ? "Works year-round and through the winter wedding season." : "Heavy and dressy — made for the winter wedding season.");
    else why.push(w < 1.5 ? "Light for the heat; needs a layer and tights to work in winter." : "Covers up enough for cool days and winter with a layer.");
  } else if (m.main === "outerwear") {
    Object.assign(fits, { summer: w <= 1.6 && sub !== "raincoat", spring: w <= 2.8, autumn: w >= 1.5, winter: w >= 2 });
    why.push(sub === "raincoat" ? "A light shell for wet days." : w >= 3 ? "A proper winter layer — too warm unless it's cold." : w >= 2 ? "A layer for cool days and winter." : "A light layer you can wear in the heat.");
  } else if (m.main === "footwear") {
    const open = w < 1;
    Object.assign(fits, { summer: w <= 2, spring: true, autumn: !open, winter: !open });
    why.push(open ? "Open shoes for the heat; not for cold days." : sub === "boots" ? "Closed and warm: autumn, winter and rain." : "Closed shoes that work from summer to winter.");
  }
  if (m.main === "outerwear") {
    const shedsRain = (m.rainOk && wet !== "soaks") || wet === "fast";
    fits.monsoon = shedsRain && w <= 3;
    why.push(fits.monsoon ? "Made to keep the rain off." : shedsRain ? WET_WHY.hot : WET_WHY[wet === "mid" ? "layer" : wet]);
  } else {
    fits.monsoon = (wet === "fast" || wet === "mid") && (m.main === "footwear" || w <= 2.2);
    if (fits.monsoon && sub === "boots") why.push("Keeps your feet dry in the rain.");
    else why.push(WET_WHY[!fits.monsoon && (wet === "fast" || wet === "mid") ? "slow" : wet]);
  }
  if (notes.length) why.unshift(`${notes[0][0].toUpperCase()}${notes[0].slice(1)}.`);
  return { seasons: SEASONS.filter((s) => fits[s]), why };
}

export function itemLabel(item) {
  if (!item) return "";
  if (item.name) return item.name;
  const color = Array.isArray(item.color) && item.color[0] ? item.color[0] : "";
  const sub = item.category?.sub || item.category?.main || "item";
  return `${color} ${sub}`.trim().replace(/^\w/, (c) => c.toUpperCase());
}

const cap = (s) => String(s || "").replace(/^\w/, (c) => c.toUpperCase());

/**
 * The name StyleSync gives an item from its details, e.g. "Navy striped shirt" or "Rose gold chronograph".
 * Editing colours, pattern or type updates the name as long as the user hasn't typed their own.
 */
export function autoName(item) {
  if (!item) return "";
  if (item.analysis?.unknownType) return cap([item.color?.[0], "item"].filter(Boolean).join(" "));
  const sub = item.category?.sub || "";
  const main = SUBS[sub]?.main || item.category?.main;
  if (main === "perfume") {
    if (item.perfume?.brand && item.perfume?.label) return `${item.perfume.brand} ${item.perfume.label}`;
    const fam = PERFUME_FAMILIES.find((f) => f.id === item.perfume?.family);
    return cap([fam?.label.toLowerCase(), sub].filter(Boolean).join(" "));
  }
  if (main === "watch") {
    const metal = item.watch?.metal && item.watch.metal !== "black" ? item.watch.metal : item.color?.[0];
    return cap([metal, sub].filter(Boolean).join(" "));
  }
  const pattern = item.pattern && !["solid", "denim"].includes(item.pattern) && !sub.includes(item.pattern) ? item.pattern : "";
  return cap([item.color?.[0], pattern, sub].filter(Boolean).join(" "));
}
