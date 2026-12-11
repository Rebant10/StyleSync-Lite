// What a perfume's notes say about how it wears: how warm or cool it feels, whether it suits evenings,
// how far it projects and how office-safe it is. Used to fill in "best for" when the user leaves it blank
// and by the stylist when ranking perfumes for the day.

import { OCCASIONS, PERFUME_FAMILIES, SEASONS } from "./taxonomy.js";

// Per family: strength (how far it projects) and office-safety. Warmth and evening come from PERFUME_FAMILIES.
const STRENGTH = { fresh: 0.25, citrus: 0.2, aquatic: 0.35, aromatic: 0.4, fruity: 0.38, floral: 0.45, musky: 0.38, woody: 0.55, spicy: 0.58, leather: 0.7, oriental: 0.85, gourmand: 0.68 };
const OFFICE = { fresh: 0.95, citrus: 0.92, aquatic: 0.85, aromatic: 0.9, fruity: 0.72, floral: 0.75, musky: 0.92, woody: 0.8, spicy: 0.62, leather: 0.45, oriental: 0.35, gourmand: 0.38 };

const FAMILY = Object.fromEntries(PERFUME_FAMILIES.map((f) => [f.id, { w: 1 - f.heat, e: f.evening, s: STRENGTH[f.id], o: OFFICE[f.id] }]));

const BY_FAMILY = {
  citrus: "bergamot, lemon, lime, grapefruit, orange, mandarin, tangerine, yuzu, citron, clementine, kumquat, chinotto, lemon verbena, verbena, lemongrass, petitgrain, bitter orange, blood orange, citrus, lemon zest, orange zest",
  fresh: "green notes, green leaves, leaves, violet leaf, fig leaf, galbanum, green tea, tea, white tea, mate, bamboo, cucumber, rhubarb, aldehydes, clean notes, soap, cotton, cotton flower, petrichor, first rain, khus, pineapple leaf, tomato leaf, angelica, metallic notes, ozonic notes, fresh notes",
  aquatic: "marine notes, marine, sea notes, sea water, sea salt, salt, water notes, aquatic notes, calone, seaweed, red algae, mineral notes, ozone, water lily, lotus, blue lotus, aquozone",
  aromatic: "lavender, lavender absolute, sage, clary sage, rosemary, mint, peppermint, spearmint, basil, thyme, white thyme, juniper, juniper berries, artemisia, tarragon, eucalyptus, myrtle, cypress, pine, pine needles, fir, geranium, herbs, mastic, elemi, chamomile, caraway, fennel, coriander, gin",
  fruity: "apple, green apple, red apple, pear, nashi pear, asian pear, peach, apricot, plum, blackcurrant, cassis, raspberry, strawberry, blackberry, red berries, berries, cherry, black cherry, sour cherry, lychee, pineapple, mango, green mango, melon, watermelon, passion fruit, pomegranate, persimmon, quince, fig, papaya, coconut water, fruity notes, tropical fruits, maninka fruit, nesberry, toffee apple, fruity florals",
  floral: "rose, damask rose, may rose, turkish rose, bulgarian rose, white rose, rose petals, jasmine, jasmine sambac, mogra, water jasmine, tuberose, orange blossom, neroli, ylang-ylang, gardenia, magnolia, peony, freesia, lily, white lily, lily of the valley, lilac, violet, iris, orris, orris root, heliotrope, orchid, black orchid, tiger orchid, osmanthus, mimosa, cherry blossom, pear blossom, apricot blossom, cyclamen, honeysuckle, carnation, hyacinth, datura, moonflower, champaca, olive blossom, kewda, screwpine, rangoon creeper, white flowers, floral notes, flowers, daffodil, petalia, ginger flower, nutmeg flower, bellflower, gillyflower, african marigold, marigold, hawthorn, mignonette, pittosporum, tiare, frangipani",
  musky: "musk, white musk, clean musk, chantilly musk, ambrette, ambrette seeds, cashmere, cashmeran, skin notes, ambergris, ambroxan, ambrox, ambrofix, iso e super",
  woody: "sandalwood, mysore sandalwood, cedar, cedarwood, virginia cedar, atlas cedar, vetiver, patchouli, oakmoss, moss, guaiac wood, rosewood, papyrus, birch, driftwood, oak, cashmere wood, amberwood, woody notes, woods, wood, dry wood, white woods, smoky woods, blonde woods, mahogany, balsa wood, apple tree wood, fig tree wood, sycamore, akigalawood, pepperwood, baked earth, earth, mitti",
  spicy: "pepper, black pepper, white pepper, pink pepper, sichuan pepper, chinese pepper, cardamom, cinnamon, cassia, clove, nutmeg, saffron, ginger, star anise, anise, licorice, cumin, paprika, pimento, oregano, spices, spicy notes, fresh spices, bay leaf",
  leather: "leather, suede, tobacco, tobacco leaf, tobacco blossom, smoke, birch tar, styrax, castoreum, truffle",
  oriental: "amber, white amber, black amber, mineral amber, oud, aged oud, agarwood, incense, olibanum, frankincense, myrrh, labdanum, cistus, benzoin, opoponax, resins, fir resin, peru balsam, balsam, tolu",
  gourmand: "vanilla, black vanilla, vanilla orchid, whipped vanilla, tonka bean, tonka, coumarin, coffee, cacao, cocoa, chocolate, praline, caramel, toffee, honey, sugar, brown sugar, cotton candy, almond, bitter almond, almond milk, coconut, coconut milk, whipped cream, cream, milk, kulfi, rum, cognac, dates, dried fruits, chestnut, gourmand notes, mahonial",
};

// Notes that wear differently from the rest of their family: [warmth, evening, strength, office].
const TWEAK = {
  neroli: [0.18, 0.25, 0.35, 0.92],
  "orange blossom": [0.42, 0.52, 0.5, 0.75],
  lavender: [0.32, 0.4, 0.38, 0.95],
  geranium: [0.35, 0.4, 0.4, 0.85],
  "pink pepper": [0.35, 0.4, 0.4, 0.85],
  ginger: [0.32, 0.35, 0.38, 0.9],
  cardamom: [0.5, 0.52, 0.42, 0.82],
  "black pepper": [0.48, 0.5, 0.45, 0.8],
  pepper: [0.45, 0.48, 0.45, 0.82],
  "sichuan pepper": [0.35, 0.4, 0.45, 0.85],
  coriander: [0.4, 0.4, 0.38, 0.85],
  saffron: [0.8, 0.82, 0.72, 0.5],
  cinnamon: [0.86, 0.8, 0.6, 0.45],
  clove: [0.86, 0.8, 0.62, 0.42],
  vetiver: [0.42, 0.45, 0.5, 0.92],
  khus: [0.12, 0.25, 0.45, 0.9],
  cedar: [0.45, 0.5, 0.45, 0.92],
  sandalwood: [0.58, 0.62, 0.5, 0.82],
  patchouli: [0.68, 0.72, 0.68, 0.55],
  oakmoss: [0.55, 0.6, 0.55, 0.72],
  birch: [0.72, 0.7, 0.68, 0.55],
  "guaiac wood": [0.7, 0.75, 0.6, 0.6],
  amberwood: [0.65, 0.66, 0.82, 0.6],
  "iso e super": [0.45, 0.5, 0.42, 0.95],
  ambroxan: [0.48, 0.52, 0.8, 0.75],
  ambergris: [0.48, 0.52, 0.65, 0.8],
  "white musk": [0.38, 0.45, 0.32, 0.96],
  musk: [0.48, 0.56, 0.42, 0.88],
  iris: [0.45, 0.55, 0.38, 0.95],
  violet: [0.38, 0.45, 0.32, 0.88],
  "lily of the valley": [0.25, 0.32, 0.38, 0.92],
  freesia: [0.28, 0.32, 0.35, 0.9],
  peony: [0.28, 0.35, 0.35, 0.88],
  magnolia: [0.32, 0.4, 0.4, 0.86],
  "cherry blossom": [0.28, 0.34, 0.3, 0.82],
  tuberose: [0.6, 0.8, 0.82, 0.38],
  jasmine: [0.5, 0.62, 0.6, 0.68],
  mogra: [0.45, 0.6, 0.6, 0.65],
  "ylang-ylang": [0.55, 0.65, 0.6, 0.55],
  gardenia: [0.5, 0.62, 0.6, 0.6],
  heliotrope: [0.6, 0.62, 0.5, 0.65],
  carnation: [0.6, 0.65, 0.55, 0.6],
  rose: [0.45, 0.55, 0.5, 0.72],
  "damask rose": [0.5, 0.6, 0.6, 0.65],
  kewda: [0.45, 0.55, 0.65, 0.55],
  coconut: [0.55, 0.5, 0.48, 0.55],
  "coconut milk": [0.52, 0.48, 0.45, 0.6],
  almond: [0.7, 0.7, 0.55, 0.5],
  honey: [0.85, 0.85, 0.72, 0.3],
  oud: [0.95, 0.95, 0.95, 0.2],
  "aged oud": [0.95, 0.95, 0.95, 0.2],
  agarwood: [0.95, 0.95, 0.95, 0.2],
  incense: [0.78, 0.85, 0.7, 0.45],
  myrrh: [0.85, 0.88, 0.72, 0.4],
  benzoin: [0.85, 0.82, 0.62, 0.5],
  "fir resin": [0.7, 0.75, 0.62, 0.55],
  tobacco: [0.85, 0.9, 0.75, 0.38],
  "tobacco leaf": [0.85, 0.9, 0.75, 0.38],
  suede: [0.6, 0.65, 0.45, 0.72],
  smoke: [0.85, 0.9, 0.72, 0.35],
  plum: [0.62, 0.7, 0.52, 0.55],
  dates: [0.88, 0.85, 0.72, 0.3],
  cherry: [0.6, 0.72, 0.55, 0.5],
  "black cherry": [0.65, 0.75, 0.6, 0.45],
  pineapple: [0.25, 0.4, 0.5, 0.7],
  apple: [0.22, 0.32, 0.32, 0.85],
  "green apple": [0.15, 0.28, 0.32, 0.88],
  pear: [0.28, 0.38, 0.32, 0.82],
  melon: [0.15, 0.25, 0.3, 0.85],
  watermelon: [0.08, 0.2, 0.28, 0.85],
  "passion fruit": [0.25, 0.45, 0.4, 0.68],
  blackcurrant: [0.32, 0.45, 0.45, 0.72],
  fig: [0.38, 0.42, 0.38, 0.82],
  "baked earth": [0.35, 0.4, 0.5, 0.75],
  mitti: [0.35, 0.4, 0.5, 0.75],
  petrichor: [0.22, 0.3, 0.4, 0.85],
  "first rain": [0.22, 0.3, 0.4, 0.85],
  aldehydes: [0.3, 0.45, 0.45, 0.85],
  "metallic notes": [0.25, 0.35, 0.4, 0.88],
  "mineral notes": [0.18, 0.3, 0.4, 0.9],
  "sea salt": [0.15, 0.25, 0.38, 0.9],
  salt: [0.15, 0.25, 0.38, 0.9],
  truffle: [0.75, 0.85, 0.6, 0.4],
  licorice: [0.78, 0.78, 0.6, 0.45],
  rum: [0.85, 0.9, 0.65, 0.3],
  cognac: [0.85, 0.9, 0.65, 0.3],
  coffee: [0.8, 0.85, 0.68, 0.35],
  "tonka bean": [0.78, 0.78, 0.62, 0.5],
  vanilla: [0.8, 0.78, 0.62, 0.48],
};

// Notes that read as "occasion wear" in India: weddings, festivals, attar territory.
const CELEBRATION = new Set(["oud", "aged oud", "agarwood", "rose", "damask rose", "saffron", "sandalwood", "mysore sandalwood", "jasmine", "jasmine sambac", "mogra", "kewda", "amber", "incense", "tuberose", "musk"]);

const NOTE = new Map();
for (const [family, list] of Object.entries(BY_FAMILY)) {
  for (const raw of list.split(",")) {
    const key = raw.trim();
    if (!key || NOTE.has(key)) continue;
    const [w, e, s, o] = TWEAK[key] || [FAMILY[family].w, FAMILY[family].e, FAMILY[family].s, FAMILY[family].o];
    NOTE.set(key, { key, family, w, e, s, o });
  }
}

/** Every note the dictionary knows, for suggestions while typing. */
export const KNOWN_NOTES = [...NOTE.keys()].sort();

const normalize = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[()[\]"'.]/g, " ")
    .replace(/\b(accord|absolute|essence|oil|extract|co2)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const singular = (w) => (w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/** What the dictionary knows about a note, matching "Calabrian bergamot" to bergamot and so on. */
export function noteInfo(note) {
  const key = normalize(note);
  if (!key) return null;
  if (NOTE.has(key)) return NOTE.get(key);
  const words = key.split(" ");
  for (let len = Math.min(3, words.length); len >= 1; len--) {
    for (let start = words.length - len; start >= 0; start--) {
      const part = words.slice(start, start + len);
      for (const cand of [part.join(" "), [...part.slice(0, -1), singular(part[part.length - 1])].join(" ")]) {
        if (NOTE.has(cand)) return NOTE.get(cand);
      }
    }
  }
  return null;
}

/** "bergamot, pink pepper & vetiver" → ["bergamot", "pink pepper", "vetiver"]. */
export function parseNotes(text) {
  if (Array.isArray(text)) return text.map((n) => String(n).trim()).filter(Boolean);
  return String(text || "")
    .split(/[,;\n/]|\s&\s|\sand\s/i)
    .map((n) => n.trim())
    .filter(Boolean);
}

/** "top | heart | base" (the catalogue's compact form) → { top, heart, base }. */
export function parsePyramid(text) {
  const [top = "", heart = "", base = ""] = String(text || "").split("|");
  return { top: parseNotes(top), heart: parseNotes(heart), base: parseNotes(base) };
}

export const allNotes = (p) => [...(p?.top || []), ...(p?.heart || []), ...(p?.base || [])];
export const notesText = (p) => (allNotes(p).length ? allNotes(p).join(", ") : String(p?.notes || ""));

// The heart is the perfume's character; the base lasts longest but is mostly the same few fixatives.
const TIER_WEIGHT = { top: 0.28, heart: 0.4, base: 0.32 };
// Base notes nearly every perfume shares, so they say little about this one.
const GENERIC = new Map([
  ["musk", 0.45], ["white musk", 0.45], ["cedar", 0.5], ["cedarwood", 0.5], ["amber", 0.55], ["woody notes", 0.45], ["woods", 0.45], ["wood", 0.45],
  ["oakmoss", 0.55], ["moss", 0.55], ["sandalwood", 0.6], ["patchouli", 0.6], ["vetiver", 0.6], ["tonka bean", 0.6], ["vanilla", 0.7],
]);
// Averages drift to the middle; push them back out so a fresh scent reads fresh and a heavy one heavy.
const stretch = (v, k) => 0.5 + (v - 0.5) * k;
const CONCENTRATION = { "body mist": -0.2, deodorant: -0.25, cologne: -0.12, "eau de toilette": -0.04, "eau de parfum": 0.05, attar: 0.15 };
const LEVEL = { light: 0.25, moderate: 0.5, strong: 0.82 };
const TIME = { day: 0.25, any: 0.5, night: 0.82 };
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/**
 * How a perfume wears, from its notes (top/heart/base, or a flat list) and whatever the user told us.
 * `familySet` / `intensitySet` say whether family and intensity were chosen by the user (they then weigh in)
 * or are just earlier guesses (ignored, so editing notes keeps the guess fresh).
 */
export function scentProfile({ top, heart, base, notes, family, intensity, sub, time, familySet = true, intensitySet = true } = {}) {
  const tiers = { top: parseNotes(top), heart: parseNotes(heart), base: parseNotes(base) };
  if (!allNotes(tiers).length) tiers.heart = parseNotes(notes);
  const present = Object.keys(tiers).filter((t) => tiers[t].length);
  const tierSum = present.reduce((s, t) => s + TIER_WEIGHT[t], 0) || 1;
  const known = [];
  const unknown = [];
  for (const t of present) {
    const list = tiers[t];
    const decay = list.map((_, i) => 1 / (1 + 0.2 * i));
    const dsum = decay.reduce((s, d) => s + d, 0);
    list.forEach((note, i) => {
      const info = noteInfo(note);
      const generic = t === "base" ? GENERIC.get(info?.key) || 1 : 1;
      if (info) known.push({ note, tier: t, info, weight: (TIER_WEIGHT[t] / tierSum) * (decay[i] / dsum) * generic });
      else unknown.push(note);
    });
  }
  const total = known.reduce((s, k) => s + k.weight, 0);
  const share = Object.fromEntries(PERFUME_FAMILIES.map((f) => [f.id, 0]));
  const avg = { w: 0, e: 0, s: 0, o: 0 };
  for (const k of known) {
    const wt = k.weight / total;
    share[k.info.family] += wt;
    for (const axis of ["w", "e", "s", "o"]) avg[axis] += k.info[axis] * wt;
  }
  const userFamily = familySet && FAMILY[family] ? family : null;
  const inferredFamily = known.length ? Object.entries(share).sort((a, b) => b[1] - a[1])[0][0] : null;
  const fam = FAMILY[userFamily || inferredFamily || family || "fresh"] || FAMILY.fresh;
  const spread = known.length ? { w: stretch(avg.w, 1.7), e: stretch(avg.e, 1.6), s: stretch(avg.s, 1.5), o: avg.o } : null;
  let p = spread || { ...fam };
  if (spread && userFamily) p = Object.fromEntries(Object.keys(spread).map((a) => [a, 0.65 * spread[a] + 0.35 * fam[a]]));
  if (TIME[time] !== undefined) p = { ...p, e: 0.5 * p.e + 0.5 * TIME[time] };
  let s = clamp01(p.s + (CONCENTRATION[sub] || 0));
  if (intensitySet && LEVEL[intensity]) s = known.length ? 0.6 * LEVEL[intensity] + 0.4 * s : LEVEL[intensity];
  const celebration = known.filter((k) => CELEBRATION.has(k.info.key)).reduce((sum, k) => sum + k.weight / total, 0);
  return {
    w: clamp01(p.w),
    e: clamp01(p.e),
    s,
    o: clamp01(p.o),
    family: userFamily || inferredFamily || (FAMILY[family] ? family : "fresh"),
    intensity: s < 0.36 ? "light" : s < 0.6 ? "moderate" : "strong",
    share,
    celebration,
    known,
    unknown,
    sub,
  };
}

const OCCASION_IDS = OCCASIONS.map((o) => o.id);

/** The occasions, seasons and time of day a perfume suits, with a line or two on why. */
export function inferBestFor(profile) {
  const { w, e, s, o, share, celebration, sub } = profile;
  const fresh = share.citrus + share.fresh + share.aquatic;
  const sweet = share.gourmand + 0.5 * share.fruity;

  const seasons = [];
  if (w < 0.45) seasons.push("summer");
  if ((w < 0.5 && e < 0.62 && fresh + share.aromatic >= 0.3) || profile.known.some((k) => ["petrichor", "first rain", "baked earth", "mitti", "khus"].includes(k.info.key))) seasons.push("monsoon");
  if (w < 0.72) seasons.push("spring");
  if (w > 0.38) seasons.push("autumn");
  if (w > 0.58) seasons.push("winter");
  if (seasons.length < 2) seasons.push(w > 0.5 ? "autumn" : "spring");
  const orderedSeasons = SEASONS.filter((x) => seasons.includes(x));

  const time = e < 0.42 ? "day" : e > 0.66 ? "night" : "any";

  const near = (v, target) => 1 - Math.abs(v - target);
  const attar = sub === "attar" ? 0.15 : 0;
  const scores = {
    office: 0.5 * o + 0.3 * (1 - s) + 0.2 * (1 - Math.max(0, w - 0.6)),
    interview: 0.55 * o + 0.3 * (1 - s) + 0.15 * (1 - sweet),
    college: 0.4 * (1 - s) + 0.3 * (1 - e) + 0.3 * clamp01(fresh + share.fruity + share.aromatic),
    casual: 0.35 * (1 - e) + 0.35 * near(s, 0.4) + 0.3 * clamp01(fresh + share.fruity + share.aromatic + share.musky),
    date: 0.4 * e + 0.3 * clamp01(sweet + share.musky + share.floral + share.oriental) + 0.3 * near(s, 0.65),
    party: 0.45 * s + 0.35 * e + 0.2 * clamp01(sweet + share.spicy),
    wedding: 0.4 * clamp01(celebration + share.oriental) + 0.3 * s + 0.3 * e + attar,
    festive: 0.45 * clamp01(celebration + share.oriental + share.spicy) + 0.3 * s + 0.1 * e + attar + 0.05,
    sports: 0.6 * fresh + 0.4 * (1 - s),
    travel: 0.45 * (1 - s) + 0.35 * o + 0.2 * (1 - w),
  };
  const bar = { office: 0.7, interview: 0.74, college: 0.6, casual: 0.6, date: 0.6, party: 0.62, wedding: 0.6, festive: 0.6, sports: 0.66, travel: 0.66 };
  const ranked = OCCASION_IDS.map((id) => [id, scores[id] - bar[id]]).sort((a, b) => b[1] - a[1]);
  let occasions = ranked.filter(([, v]) => v >= 0).slice(0, 4).map(([id]) => id);
  if (occasions.length < 2) occasions = ranked.slice(0, 2).map(([id]) => id);

  return { seasons: orderedSeasons, occasions, time, why: whyLines(profile, occasions) };
}

const listNotes = (arr) => (arr.length > 1 ? `${arr.slice(0, -1).join(", ")} and ${arr[arr.length - 1]}` : arr[0] || "");
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function pick(profile, by, n = 2) {
  const seen = new Set();
  return [...profile.known]
    .sort((a, b) => by(b.info) * b.weight - by(a.info) * a.weight)
    .map((k) => k.note.toLowerCase())
    .filter((note) => !seen.has(note) && seen.add(note))
    .slice(0, n);
}

function whyLines(profile, occasions) {
  if (!profile.known.length) return [];
  const out = [];
  if (profile.w < 0.38) out.push(`${cap(listNotes(pick(profile, (i) => 1 - i.w)))} keep it cool and crisp in the heat.`);
  else if (profile.w > 0.62) out.push(`${cap(listNotes(pick(profile, (i) => i.w)))} give it warmth for cooler months.`);
  else out.push(`${cap(listNotes(pick(profile, (i) => 1 - Math.abs(i.w - 0.5))))} keep it balanced for most of the year.`);
  if (profile.e > 0.66) out.push("Deep enough to carry an evening.");
  else if (profile.e < 0.42) out.push("Bright enough for daytime.");
  if (profile.s >= 0.6) out.push("It projects a lot: one or two sprays is plenty.");
  else if (profile.s < 0.36) out.push("Stays close to the skin, so it's safe in closed rooms.");
  else if (occasions.includes("office") || occasions.includes("interview")) out.push("Noticeable without crowding a meeting room.");
  return out;
}

/**
 * What was chosen (by the user or the catalogue) rather than guessed. Perfumes saved before `set` existed
 * had family, strength and time picked from dropdowns.
 */
export const chosen = (perfume) => ({ family: true, intensity: true, time: true, bestFor: false, ...(perfume?.set && { family: false, intensity: false, time: false, ...perfume.set }) });

/** The profile of a stored perfume, letting only the chosen fields steer the guess. */
export function profileOf(perfume = {}, sub) {
  const set = chosen(perfume);
  const time = set.bestFor && perfume.bestFor?.time ? perfume.bestFor.time : set.time ? perfume.timeOfDay : undefined;
  return scentProfile({ ...perfume, sub, time, familySet: set.family, intensitySet: set.intensity });
}

/**
 * A perfume as stored on a wardrobe item, with everything that wasn't chosen worked out from the notes.
 * `set` records what was chosen: { family, intensity, time, bestFor }.
 */
export function completePerfume(raw = {}, sub) {
  const set = chosen({ set: {}, ...raw });
  const tiers = { top: parseNotes(raw.top), heart: parseNotes(raw.heart), base: parseNotes(raw.base) };
  const profile = profileOf({ ...raw, ...tiers, set }, sub);
  const guess = inferBestFor(profile);
  const bestFor =
    set.bestFor && raw.bestFor
      ? { seasons: raw.bestFor.seasons || [], occasions: raw.bestFor.occasions || [], time: raw.bestFor.time || "any" }
      : { seasons: guess.seasons, occasions: guess.occasions, time: set.time && raw.timeOfDay ? raw.timeOfDay : guess.time };
  return {
    ...raw,
    ...tiers,
    notes: notesText({ ...tiers, notes: raw.notes }),
    family: set.family && FAMILY[raw.family] ? raw.family : profile.family,
    intensity: set.intensity && LEVEL[raw.intensity] ? raw.intensity : profile.intensity,
    timeOfDay: bestFor.time,
    bestFor,
    set,
  };
}

/** A new perfume with nothing chosen yet. */
export const blankPerfume = () => completePerfume({ set: {} });
