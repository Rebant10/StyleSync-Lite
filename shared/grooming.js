// Hair, beard and skin-tone knowledge shared by the server (prompts, stylist tips) and the client
// (face scan, recommendations and the 3D model — every style carries a render recipe `r`).

import { hexToRgb, rgbToHex, rgbToLab } from "./colors.js";

// ─── Face shapes ───────────────────────────────────────────────────────────────
// `head` drives the 3D head: widths are relative to the cheekbones, `length` is height/width.

export const FACE_SHAPES = {
  oval: {
    label: "Oval",
    summary: "Balanced proportions, slightly longer than wide, with a gently rounded jaw.",
    goal: "Almost anything works. Keep some volume on top and avoid heavy fringes that hide your balance.",
    head: { length: 1.36, forehead: 0.9, jaw: 0.8, chin: 0.42, jawCorner: 0.35 },
  },
  round: {
    label: "Round",
    summary: "Face length and width are similar, with full cheeks and a soft jawline.",
    goal: "Add height on top and keep the sides tight to elongate. Angular beards sharpen the jaw.",
    head: { length: 1.16, forehead: 0.92, jaw: 0.88, chin: 0.56, jawCorner: 0.15 },
  },
  square: {
    label: "Square",
    summary: "Strong, wide jaw with a broad forehead and fairly straight sides.",
    goal: "Show off the jaw or soften it with texture. Short sides and classic cuts look sharp.",
    head: { length: 1.22, forehead: 0.95, jaw: 0.94, chin: 0.62, jawCorner: 0.9 },
  },
  rectangle: {
    label: "Rectangle",
    summary: "Long like an oblong face but with a square, angular jaw and straight sides.",
    goal: "Keep height modest and add width at the sides; a fringe shortens the face and softens the jaw.",
    head: { length: 1.5, forehead: 0.94, jaw: 0.92, chin: 0.6, jawCorner: 0.85 },
  },
  oblong: {
    label: "Oblong",
    summary: "Noticeably longer than wide with a long, straight cheek line and a rounded chin.",
    goal: "Avoid extra height. Fringes, side volume and fuller beard sides make the face look balanced.",
    head: { length: 1.56, forehead: 0.88, jaw: 0.84, chin: 0.48, jawCorner: 0.3 },
  },
  heart: {
    label: "Heart",
    summary: "Wider forehead and cheekbones narrowing to a slim, pointed chin.",
    goal: "Balance the narrow chin — add volume low (beards, chin-length layers) and keep the top softer.",
    head: { length: 1.34, forehead: 0.98, jaw: 0.72, chin: 0.3, jawCorner: 0.2 },
  },
  diamond: {
    label: "Diamond",
    summary: "High, wide cheekbones with a narrower forehead and chin.",
    goal: "Add width at the forehead and chin: fringes, side-swept styles and fuller chin beards.",
    head: { length: 1.38, forehead: 0.78, jaw: 0.74, chin: 0.32, jawCorner: 0.25 },
  },
  triangle: {
    label: "Triangle",
    summary: "Narrower forehead with a broad, prominent jaw — the widest part is at the bottom.",
    goal: "Build volume and width up top, keep the sides a little fuller, and keep beards short at the jaw corners.",
    head: { length: 1.28, forehead: 0.78, jaw: 0.98, chin: 0.62, jawCorner: 0.75 },
  },
};

export const FACE_SHAPE_IDS = Object.keys(FACE_SHAPES);

// Face-shape fit in FACE_SHAPE_IDS order: oval, round, square, rectangle, oblong, heart, diamond, triangle.
const f = (...v) => Object.fromEntries(FACE_SHAPE_IDS.map((id, i) => [id, v[i]]));

// ─── Lengths ──────────────────────────────────────────────────────────────────

/** Longest part of the hair, in centimetres. */
export const HAIR_LENGTHS = [
  { id: "shaved", cm: 0, label: "Shaved", hint: "Razor or #0" },
  { id: "buzz", cm: 0.8, label: "Buzzed", hint: "Clipper #1–#3 all over" },
  { id: "cropped", cm: 2.5, label: "Cropped", hint: "Under 3 cm — barely grabbable" },
  { id: "short", cm: 4.5, label: "Short", hint: "3–6 cm on top" },
  { id: "medium", cm: 8, label: "Medium", hint: "6–10 cm, can be pushed back" },
  { id: "long-top", cm: 12, label: "Long on top", hint: "Fringe reaches the eyebrows" },
  { id: "ear", cm: 16, label: "Ear length", hint: "Covers the ears" },
  { id: "chin", cm: 22, label: "Chin length", hint: "Bob territory" },
  { id: "shoulder", cm: 30, label: "Shoulder length", hint: "Touches the shoulders" },
  { id: "long", cm: 42, label: "Long", hint: "Past the shoulder blades" },
  { id: "very-long", cm: 58, label: "Very long", hint: "Mid-back or longer" },
];

/** Beard length in millimetres. */
export const BEARD_LENGTHS = [
  { id: "clean", mm: 0, label: "Clean shaven", hint: "Shaved today" },
  { id: "light-stubble", mm: 1, label: "Light stubble", hint: "1–2 days" },
  { id: "stubble", mm: 3, label: "Stubble", hint: "3–5 days" },
  { id: "heavy-stubble", mm: 6, label: "Heavy stubble", hint: "1–2 weeks" },
  { id: "short", mm: 12, label: "Short beard", hint: "3–5 weeks" },
  { id: "medium", mm: 25, label: "Medium beard", hint: "2–3 months" },
  { id: "long", mm: 50, label: "Long beard", hint: "4–6 months" },
  { id: "very-long", mm: 90, label: "Very long", hint: "8 months +" },
];

export const GROWTH = { hairCmPerWeek: 0.3, beardMmPerWeek: 2.6 };

// ─── Fades ────────────────────────────────────────────────────────────────────
// line: how high the fade climbs the side of the head (0 = neckline, 1 = top of the head's side) ·
// skin: shaved to the skin at the bottom · zone: where it applies (all round, temples only, around the ear, dropping to the nape)

export const HAIR_FADES = [
  { id: "none", label: "No fade", hint: "Scissor-cut sides, one even length", line: 0 },
  { id: "low-taper", label: "Low taper", hint: "Only the sideburns and neckline are tapered", line: 0.18, taper: true },
  { id: "high-taper", label: "High taper", hint: "Tapered sideburns and neck, blended a little higher", line: 0.36, taper: true },
  { id: "low", label: "Low fade", hint: "Starts just above the ears", line: 0.32 },
  { id: "mid", label: "Mid fade", hint: "Starts at the temples", line: 0.55 },
  { id: "high", label: "High fade", hint: "Climbs almost to the top of the head", line: 0.82 },
  { id: "skin", label: "Skin fade", hint: "Shaved to the skin at the bottom, mid height", line: 0.58, skin: true },
  { id: "drop", label: "Drop fade", hint: "Curves down behind the ear to the nape", line: 0.55, zone: "drop" },
  { id: "burst", label: "Burst fade", hint: "Semicircle around the ear; length kept at the nape", line: 0.6, skin: true, zone: "burst" },
  { id: "temple", label: "Temple fade", hint: "Just the temples and sideburns", line: 0.42, zone: "temple" },
  { id: "undercut", label: "Undercut", hint: "Sides clipped short with a hard line, no blend", line: 0.68, hard: true },
];

export const BEARD_FADES = [
  { id: "none", label: "No fade", hint: "Sideburns and cheeks the same length as the beard" },
  { id: "sideburn", label: "Sideburn blend", hint: "Sideburns blend from your haircut into the beard", from: 0.43, to: 0.62 },
  { id: "low", label: "Low beard fade", hint: "Cheeks fade shorter down to the jawline", from: 0.5, to: 0.88 },
  { id: "high", label: "High beard fade", hint: "Fades from the temple to mid-cheek", from: 0.43, to: 0.74 },
  { id: "skin", label: "Skin fade into beard", hint: "Shaved at the top of the sideburns, full at the jaw", from: 0.45, to: 0.82, skin: true },
];

export const hairFade = (id) => HAIR_FADES.find((x) => x.id === id) || HAIR_FADES[0];
export const beardFade = (id) => BEARD_FADES.find((x) => x.id === id) || BEARD_FADES[0];

const nearest = (list, key, v) => list.reduce((best, x) => (Math.abs(x[key] - v) < Math.abs(best[key] - v) ? x : best), list[0]);
export const hairLengthInfo = (cm) => nearest(HAIR_LENGTHS, "cm", Number(cm) || 0);
export const beardLengthInfo = (mm) => nearest(BEARD_LENGTHS, "mm", Number(mm) || 0);

export const DEFAULT_LENGTHS = { male: { hairLength: 4.5, beardLength: 3 }, female: { hairLength: 30, beardLength: 0 }, other: { hairLength: 8, beardLength: 0 } };

// ─── Hairstyles ───────────────────────────────────────────────────────────────
// min: longest length the cut needs (cm) · r: 3D recipe (top/sides/back in cm, fringe/lift/layers 0–1,
// sweep: back | side | forward | up | center | messy, part, fade, tie, bangs, texture override)
// vibe: outfits it suits · howTo: everyday styling · ask: what to tell the barber

const H = (id, name, gender, min, maintenance, hairTypes, fit, r, vibe, ask, howTo, products) => ({
  id, name, gender, min, maintenance, hairTypes, fit, r, vibe, ask, howTo, products,
  length: min < 6 ? "short" : min < 20 ? "medium" : "long",
});
const ALL = ["straight", "wavy", "curly", "coily"];
const SW = ["straight", "wavy"];

export const HAIR_STYLES = [
  // Masculine
  H("shaved", "Clean Shaved Head", "male", 0, "medium", ALL, f(0.86, 0.38, 0.9, 0.62, 0.58, 0.62, 0.7, 0.55),
    { top: 0, sides: 0, back: 0 }, ["casual", "sporty", "streetwear", "formal"],
    "Razor or #0 all over, rounded neckline.", "Shave every 2–3 days; moisturise and use SPF.", "Head shaver, SPF 30"),
  H("buzz", "Buzz Cut", "male", 0.8, "low", ALL, f(0.9, 0.42, 0.95, 0.7, 0.5, 0.56, 0.78, 0.5),
    { top: 0.8, sides: 0.5, back: 0.5 }, ["casual", "sporty", "streetwear"],
    "Clipper guard #2–#3 all over with a clean, squared neckline.", "Nothing to style — run a damp hand over it.", "None — just sunscreen on the scalp"),
  H("crew-cut", "Crew Cut", "male", 2.5, "low", ALL, f(0.9, 0.72, 0.94, 0.78, 0.72, 0.7, 0.76, 0.66),
    { top: 2.5, sides: 0.8, back: 0.8, lift: 0.25, sweep: "up", fade: true }, ["office", "casual", "sporty", "formal"],
    "Tapered #2 sides, 2–3 cm on top slightly longer at the front hairline.", "Push the front up with a pea-size of paste.", "Light matte paste"),
  H("caesar", "Caesar Cut", "male", 2.5, "low", ALL, f(0.86, 0.55, 0.9, 0.9, 0.9, 0.84, 0.88, 0.6),
    { top: 2.5, sides: 0.8, back: 0.8, fringe: 0.7, sweep: "forward", bangs: 0.55, fade: true }, ["casual", "office", "streetwear"],
    "Even 2–3 cm on top brushed forward, short horizontal fringe, tapered sides.", "Brush forward and press the fringe flat with a little cream.", "Light cream"),
  H("textured-crop", "Textured French Crop", "male", 3.5, "low", SW, f(0.9, 0.64, 0.86, 0.9, 0.92, 0.84, 0.86, 0.68),
    { top: 3.5, sides: 0.5, back: 0.6, fringe: 0.6, sweep: "messy", fade: true, layers: 0.6 }, ["casual", "streetwear", "smart-casual"],
    "Skin or low fade on the sides, 3 cm of choppy texture on top, short blunt fringe.", "Towel-dry, rub clay between palms and scrunch the top forward.", "Matte clay or sea-salt spray"),
  H("ivy-league", "Ivy League", "male", 4, "medium", SW, f(0.92, 0.76, 0.92, 0.82, 0.8, 0.84, 0.82, 0.76),
    { top: 4, sides: 1, back: 1, lift: 0.3, sweep: "side", part: "side" }, ["office", "formal", "smart-casual"],
    "Crew-cut base left long enough at the front to part; scissor-blend the top.", "Part on your natural side, comb across with a little cream.", "Medium-hold cream"),
  H("spiky", "Short Spiky", "male", 4, "medium", SW, f(0.84, 0.86, 0.86, 0.58, 0.54, 0.72, 0.7, 0.8),
    { top: 4, sides: 1, back: 1, lift: 0.7, sweep: "up", texture: "spiky", fade: true }, ["casual", "streetwear", "party"],
    "Point-cut 3–5 cm on top, tapered sides.", "Work wax through dry hair and pinch the ends upward.", "Fibre wax"),
  H("faux-hawk", "Faux Hawk", "male", 5, "medium", SW, f(0.84, 0.92, 0.84, 0.5, 0.48, 0.66, 0.62, 0.86),
    { top: 5.5, sides: 0.4, back: 0.6, lift: 0.85, sweep: "up", fade: true, ridge: true }, ["streetwear", "party", "casual"],
    "Mid fade, leave 5–7 cm in a strip down the centre, shorter at the crown.", "Blow-dry towards the centre and pinch into a soft ridge.", "Strong-hold paste"),
  H("side-part", "Classic Side Part", "male", 5, "medium", SW, f(0.92, 0.76, 0.92, 0.86, 0.84, 0.84, 0.8, 0.78),
    { top: 5, sides: 1.6, back: 1.4, lift: 0.35, sweep: "side", part: "side" }, ["formal", "office", "smart-casual", "ethnic"],
    "Scissor-cut sides with a soft or hard part line, 4–6 cm on top combed to the side.", "Comb a deep side part on damp hair, smooth with cream.", "Medium-shine cream"),
  H("curly-taper", "Curly Top Taper", "male", 5, "medium", ["curly", "coily"], f(0.92, 0.8, 0.9, 0.84, 0.78, 0.86, 0.86, 0.82),
    { top: 5.5, sides: 0.6, back: 0.7, lift: 0.4, sweep: "none", fade: true, texture: "curly" }, ["casual", "streetwear", "smart-casual", "party"],
    "Low taper fade, keep 5–7 cm of curls on top, shape with a round outline.", "Scrunch curl cream into wet hair and let it air-dry — don't touch.", "Curl cream, leave-in conditioner"),
  H("short-afro", "Short Afro", "male", 4, "low", ["coily", "curly"], f(0.9, 0.62, 0.92, 0.8, 0.7, 0.82, 0.84, 0.82),
    { top: 4.5, sides: 2.5, back: 2.5, lift: 0.3, sweep: "none", texture: "coily" }, ["casual", "streetwear", "office"],
    "Even rounded shape, 4–5 cm on top blending to 2–3 cm sides, crisp line-up.", "Moisturise, then pick out lightly for an even round shape.", "Leave-in, afro pick"),
  H("high-top", "High-top Fade", "male", 7, "medium", ["coily"], f(0.86, 0.9, 0.8, 0.46, 0.44, 0.72, 0.62, 0.84),
    { top: 8, sides: 0.3, back: 0.4, lift: 1, sweep: "up", fade: true, texture: "coily", flatTop: true }, ["streetwear", "party", "casual"],
    "Skin fade on the sides, 7–10 cm on top shaped into a flat tall block.", "Pick up and out, then pat flat on top.", "Pick, sheen spray"),
  H("comb-over-fade", "Comb-over Fade", "male", 6, "medium", SW, f(0.9, 0.84, 0.92, 0.72, 0.68, 0.82, 0.78, 0.84),
    { top: 6.5, sides: 0.3, back: 0.5, lift: 0.4, sweep: "side", part: "side", fade: true }, ["office", "formal", "smart-casual", "party"],
    "Mid skin fade, 6–7 cm on top combed over from a shaved-in part.", "Blow-dry across, set with pomade for a clean shine.", "Water-based pomade"),
  H("quiff", "Modern Quiff", "male", 7, "medium", SW, f(0.92, 0.95, 0.88, 0.5, 0.42, 0.7, 0.74, 0.9),
    { top: 7.5, sides: 1.2, back: 1.2, lift: 0.8, sweep: "up", fade: true }, ["smart-casual", "party", "office", "casual"],
    "Short tapered sides, 6–8 cm on top graduating longer to the front, blow-dried up and back.", "Blow-dry the front up and back with a round brush, finish with clay.", "Pre-styler + light-hold pomade"),
  H("messy-fringe", "Messy Fringe", "male", 7, "low", SW, f(0.86, 0.58, 0.82, 0.94, 0.95, 0.88, 0.9, 0.66),
    { top: 7, sides: 1.5, back: 1.5, fringe: 0.85, sweep: "forward", layers: 0.7 }, ["casual", "streetwear"],
    "Textured layers on top pushed forward, fringe to the eyebrows, mid taper.", "Rough-dry forward with fingers, twist a few pieces with clay.", "Sea-salt spray + matte clay"),
  H("pompadour", "Pompadour", "male", 9, "high", SW, f(0.88, 0.92, 0.9, 0.42, 0.3, 0.6, 0.62, 0.9),
    { top: 10, sides: 0.8, back: 1, lift: 1, sweep: "back", fade: true }, ["party", "formal", "smart-casual"],
    "Undercut or fade on sides, long top swept up and back into a rounded crest.", "Blow-dry up and back over a round brush; comb pomade through for shine.", "Strong pomade, blow-dryer"),
  H("slick-back", "Slick-back Undercut", "male", 10, "high", SW, f(0.9, 0.7, 0.9, 0.62, 0.5, 0.86, 0.88, 0.74),
    { top: 11, sides: 0.4, back: 0.8, lift: 0.25, sweep: "back", fade: true, shine: 0.8 }, ["formal", "party", "office"],
    "Disconnected undercut, 10–12 cm on top combed straight back.", "Comb pomade through damp hair straight back.", "Water-based pomade"),
  H("modern-mullet", "Modern Mullet", "male", 10, "medium", ALL, f(0.84, 0.62, 0.86, 0.7, 0.62, 0.8, 0.8, 0.7),
    { top: 6, sides: 0.8, back: 12, fringe: 0.6, sweep: "messy", layers: 0.8, fade: true }, ["streetwear", "casual", "party"],
    "Burst fade around the ears, textured top, length left at the nape.", "Scrunch with sea salt; let the back flick out.", "Sea-salt spray"),
  H("curtains", "Curtains / Middle Part", "male", 12, "medium", SW, f(0.88, 0.45, 0.8, 0.88, 0.9, 0.88, 0.84, 0.6),
    { top: 12, sides: 4, back: 4, fringe: 0.5, sweep: "center", part: "center", layers: 0.5 }, ["casual", "smart-casual", "streetwear"],
    "Keep length on top and fringe to the cheekbones, soft taper on the sides, centre part.", "Blow-dry each side away from the part, curving the fringe outward.", "Texture spray, light cream"),
  H("wolf-cut-m", "Wolf Cut", "male", 13, "low", ALL, f(0.86, 0.56, 0.86, 0.86, 0.84, 0.86, 0.86, 0.66),
    { top: 9, sides: 6, back: 15, fringe: 0.7, sweep: "messy", layers: 1 }, ["streetwear", "casual", "party"],
    "Heavy shaggy layers on top and crown, curtain fringe, length kept at the back.", "Diffuse or air-dry with mousse; scrunch for choppy texture.", "Mousse, texture spray"),
  H("bro-flow", "Bro Flow", "male", 15, "low", SW, f(0.88, 0.6, 0.9, 0.82, 0.72, 0.84, 0.84, 0.72),
    { top: 15, sides: 12, back: 15, lift: 0.3, sweep: "back", layers: 0.5 }, ["casual", "smart-casual", "sporty"],
    "Grow it out evenly to cover the ears; only tidy the ends and the neck.", "Push back with fingers after a little leave-in.", "Leave-in conditioner"),
  H("twists", "Two-strand Twists", "male", 8, "medium", ["coily", "curly"], f(0.9, 0.76, 0.9, 0.82, 0.76, 0.86, 0.86, 0.82),
    { top: 9, sides: 2, back: 4, sweep: "none", texture: "twists", fade: true }, ["streetwear", "casual", "party"],
    "Taper the sides, twist 8–10 cm on top in small sections.", "Re-twist the roots weekly, sleep on a silk pillowcase.", "Twisting cream, silk durag"),
  H("locs-m", "Locs", "male", 15, "medium", ["coily", "curly"], f(0.9, 0.82, 0.9, 0.8, 0.74, 0.86, 0.86, 0.84),
    { top: 18, sides: 15, back: 22, sweep: "none", texture: "locs" }, ["streetwear", "casual", "ethnic", "party"],
    "Start with comb coils or two-strand twists; retwist every 4–6 weeks.", "Wear loose, half-up, or tied back for formal days.", "Light oil, residue-free shampoo"),
  H("man-bun", "Top Knot / Man Bun", "male", 20, "medium", ["straight", "wavy", "curly"], f(0.86, 0.72, 0.84, 0.62, 0.46, 0.76, 0.78, 0.8),
    { top: 22, sides: 0.6, back: 0.8, sweep: "back", tie: "bun-top", fade: true }, ["casual", "party", "smart-casual", "sporty"],
    "Long top (20 cm+), optional undercut, tied at the crown.", "Brush back, twist and wrap at the crown, secure with a fabric tie.", "Fabric hair tie, light cream"),
  H("surfer-waves", "Surfer Waves", "male", 20, "low", ["wavy", "straight", "curly"], f(0.88, 0.52, 0.88, 0.76, 0.66, 0.84, 0.82, 0.66),
    { top: 20, sides: 18, back: 22, fringe: 0.4, sweep: "messy", texture: "wavy", layers: 0.6 }, ["casual", "boho"],
    "Chin-to-jaw length with long layers, no hard lines.", "Sea-salt spray, scrunch, air-dry.", "Sea-salt spray"),
  H("long-flow", "Shoulder-length Flow", "male", 28, "medium", SW, f(0.86, 0.42, 0.88, 0.8, 0.72, 0.8, 0.84, 0.7),
    { top: 28, sides: 26, back: 30, lift: 0.2, sweep: "back", part: "center", layers: 0.4 }, ["casual", "boho", "smart-casual", "ethnic"],
    "Grow to the shoulders with long layers, tuck behind the ears.", "Leave-in on damp hair, rough-dry and tuck behind the ears.", "Leave-in conditioner, light oil"),
  H("360-waves", "360 Waves", "male", 1, "high", ["coily", "curly"], f(0.9, 0.5, 0.92, 0.82, 0.76, 0.82, 0.84, 0.7),
    { top: 1.2, sides: 0.8, back: 0.8, sweep: "none", texture: "coily", fade: true }, ["streetwear", "casual", "sporty"],
    "Even #1–#2 all over with a crisp line-up and a low taper.", "Brush in circles out from the crown every day; sleep in a durag.", "Wave pomade, soft brush, durag"),
  H("edgar", "Edgar Cut", "male", 3, "medium", ALL, f(0.86, 0.6, 0.88, 0.86, 0.88, 0.8, 0.8, 0.62),
    { top: 4, sides: 0.4, back: 0.5, fringe: 0.5, bangs: 0.45, sweep: "forward", fade: true }, ["streetwear", "casual"],
    "High skin fade, 3–5 cm on top combed forward and cut in a straight line across the forehead.", "Brush forward and press the line flat with a little gel.", "Light gel"),
  H("flat-top", "Flat Top", "male", 3, "medium", ALL, f(0.84, 0.86, 0.82, 0.5, 0.46, 0.72, 0.66, 0.84),
    { top: 4.5, sides: 0.4, back: 0.5, lift: 0.9, sweep: "up", fade: true, flatTop: true }, ["streetwear", "sporty", "vintage"],
    "Sides faded tight, top cut level into a flat platform 3–6 cm high.", "Blow-dry straight up, then brush the top flat.", "Firm-hold gel"),
  H("brush-up", "Textured Brush-up", "male", 4, "medium", SW, f(0.9, 0.9, 0.88, 0.56, 0.5, 0.74, 0.72, 0.86),
    { top: 6, sides: 0.8, back: 1, lift: 0.75, sweep: "up", fade: true, layers: 0.4 }, ["smart-casual", "office", "casual", "party"],
    "Mid fade, 5–7 cm on top point-cut for texture, the front a little longer.", "Blow-dry upward with your fingers, finish with matte paste.", "Matte paste"),
  H("mohawk", "Burst Fade Mohawk", "male", 5, "medium", ALL, f(0.82, 0.9, 0.82, 0.48, 0.44, 0.66, 0.64, 0.84),
    { top: 6.5, sides: 0.3, back: 0.9, lift: 0.95, sweep: "up", fade: true, ridge: true, strip: 0.026 }, ["streetwear", "party"],
    "Burst fade around the ears, a 5–8 cm strip from forehead to crown, length left at the nape.", "Blow-dry towards the centre and pinch into a soft fin.", "Strong paste or gel"),
  H("undercut", "Disconnected Undercut", "male", 7, "medium", SW, f(0.88, 0.8, 0.86, 0.66, 0.6, 0.84, 0.8, 0.78),
    { top: 9, sides: 0.4, back: 0.5, lift: 0.45, sweep: "side", part: "side", fade: true }, ["party", "streetwear", "smart-casual"],
    "Sides and back clipped to a #1 with a hard line; 8–10 cm on top left disconnected.", "Comb the top over to one side and set it with pomade.", "Medium pomade"),
  H("two-block", "Korean Two-Block", "male", 7, "medium", SW, f(0.9, 0.62, 0.86, 0.9, 0.92, 0.88, 0.88, 0.7),
    { top: 9, sides: 1, back: 1.2, fringe: 0.75, sweep: "forward", layers: 0.4 }, ["casual", "smart-casual", "streetwear"],
    "Clipper the sides and back to 1 cm under a disconnected 8–10 cm top that falls over it.", "Blow-dry the fringe down and slightly to one side; a little cream for soft texture.", "Light cream, blow-dryer"),
  H("comma", "Comma Hair", "male", 8, "medium", SW, f(0.88, 0.6, 0.86, 0.9, 0.92, 0.88, 0.86, 0.68),
    { top: 10, sides: 2, back: 2, fringe: 0.8, sweep: "side", part: "side", layers: 0.3 }, ["smart-casual", "casual", "party"],
    "Long fringe cut to curve inward like a comma on one side; soft taper on the sides.", "Blow-dry the fringe down and curve the tip inward with a round brush.", "Round brush, light wax"),
  H("induction", "Induction Cut", "male", 0.2, "low", ALL, f(0.86, 0.36, 0.92, 0.6, 0.52, 0.6, 0.68, 0.5),
    { top: 0.3, sides: 0.3, back: 0.3 }, ["sporty", "casual", "streetwear"],
    "Clipper #1 (3 mm) all over, one guard, natural neckline.", "Nothing to style; re-buzz every week.", "Sunscreen for the scalp"),
  H("buzz-lineup", "Buzz Cut with Line-up", "male", 0.5, "medium", ALL, f(0.9, 0.46, 0.95, 0.72, 0.54, 0.6, 0.78, 0.56),
    { top: 0.6, sides: 0.3, back: 0.3, fade: true }, ["streetwear", "casual", "sporty"],
    "#1–#2 on top, low fade, crisp razor line-up at the forehead and temples.", "Touch up the line-up every 1–2 weeks.", "Aftershave balm"),
  H("butch", "Butch Cut", "male", 1, "low", ALL, f(0.9, 0.44, 0.94, 0.72, 0.56, 0.6, 0.76, 0.54),
    { top: 1.2, sides: 0.9, back: 0.9, sweep: "none" }, ["casual", "sporty", "office"],
    "Clipper #3–#4 all over, one even length, squared neckline.", "Towel-dry; nothing else needed.", "None"),
  H("brush-cut", "Brush Cut", "male", 1.5, "low", ALL, f(0.9, 0.62, 0.94, 0.76, 0.66, 0.68, 0.78, 0.62),
    { top: 2, sides: 0.6, back: 0.6, lift: 0.35, sweep: "up", fade: true }, ["sporty", "casual", "office"],
    "1.5–2.5 cm on top cut to stand up like bristles, tapered #1–#2 sides.", "Brush up against the grain with a pea-size of matte paste.", "Matte paste"),
  H("high-tight", "High and Tight", "male", 1.5, "low", ALL, f(0.88, 0.6, 0.94, 0.72, 0.6, 0.66, 0.74, 0.6),
    { top: 2, sides: 0.2, back: 0.3, lift: 0.2, sweep: "up", fade: true }, ["sporty", "office", "casual"],
    "High skin fade almost to the crown, 1.5–2.5 cm left on top.", "A rub of paste on top is all it needs.", "Light paste"),
  H("princeton", "Princeton", "male", 3, "low", SW, f(0.92, 0.72, 0.92, 0.82, 0.78, 0.82, 0.82, 0.74),
    { top: 3.5, sides: 1, back: 1, lift: 0.35, sweep: "up" }, ["office", "smart-casual", "formal", "casual"],
    "Crew cut with 3–4 cm left at the front, shorter towards the crown; scissor-over-comb sides.", "Push the front up and slightly to one side with a little cream.", "Light cream"),
  H("short-side-part", "Short Side Part", "male", 3, "low", SW, f(0.92, 0.76, 0.92, 0.84, 0.8, 0.84, 0.8, 0.76),
    { top: 3.5, sides: 0.8, back: 0.9, lift: 0.2, sweep: "side", part: "side", fade: true }, ["office", "formal", "smart-casual"],
    "3–4 cm on top, a soft side part, low taper on the sides and neck.", "Comb across from the part on damp hair with a little cream.", "Medium-hold cream"),
  H("messy-crop", "Messy Crop", "male", 3, "low", SW, f(0.88, 0.62, 0.86, 0.9, 0.9, 0.84, 0.86, 0.66),
    { top: 4, sides: 0.8, back: 0.9, fringe: 0.45, sweep: "messy", layers: 0.8, fade: true }, ["casual", "streetwear"],
    "3–5 cm of choppy, point-cut layers on top falling forward, low fade.", "Rough-dry with your fingers and twist a few pieces with clay.", "Matte clay"),
  H("burst-crop", "Burst Fade Crop", "male", 3, "low", ALL, f(0.88, 0.66, 0.86, 0.86, 0.86, 0.82, 0.84, 0.68),
    { top: 3.5, sides: 0.5, back: 1.2, fringe: 0.5, sweep: "forward", layers: 0.4, fade: true }, ["streetwear", "casual"],
    "Burst fade round the ears, textured 3–4 cm crop on top, length kept at the nape.", "Rub a little clay through and push it forward.", "Matte clay"),
  H("short-curly-crop", "Short Curly Crop", "male", 3, "low", ["curly", "wavy", "coily"], f(0.9, 0.7, 0.88, 0.88, 0.86, 0.86, 0.86, 0.76),
    { top: 4, sides: 0.7, back: 0.8, fringe: 0.4, sweep: "forward", texture: "curly", fade: true }, ["casual", "streetwear", "smart-casual"],
    "Keep 3–5 cm of curls on top, mid fade, curls falling forward over the forehead.", "Scrunch curl cream into damp hair and let it dry without touching it.", "Curl cream"),
  H("sponge-curls", "Sponge Curls", "male", 2.5, "low", ["coily", "curly"], f(0.9, 0.7, 0.9, 0.82, 0.76, 0.84, 0.84, 0.76),
    { top: 3, sides: 0.5, back: 0.6, lift: 0.2, sweep: "none", texture: "coily", fade: true }, ["streetwear", "casual"],
    "Taper fade with 2.5–4 cm on top, twisted into small coils with a curl sponge.", "Moisturise, then rub the sponge in circles over the top.", "Curl sponge, leave-in"),
  H("short-quiff", "Short Quiff", "male", 4, "medium", SW, f(0.92, 0.9, 0.9, 0.62, 0.52, 0.76, 0.78, 0.86),
    { top: 5, sides: 1, back: 1, lift: 0.65, sweep: "up", fade: true }, ["smart-casual", "office", "casual", "party"],
    "4–6 cm on top, longest at the front, low fade; ask for texture at the front.", "Blow-dry the front up and back, finish with matte paste.", "Matte paste"),
  H("textured-fringe", "Textured Fringe", "male", 4, "low", SW, f(0.88, 0.62, 0.86, 0.92, 0.92, 0.86, 0.88, 0.68),
    { top: 5, sides: 0.9, back: 1, fringe: 0.7, sweep: "messy", layers: 0.6, fade: true }, ["casual", "streetwear", "smart-casual"],
    "4–6 cm of point-cut texture pushed forward into a choppy fringe, mid fade.", "Sea-salt spray, rough-dry forward, piece out the fringe with clay.", "Sea-salt spray, matte clay"),
  H("hard-part", "Hard Part Comb-over", "male", 4, "medium", SW, f(0.9, 0.84, 0.92, 0.74, 0.7, 0.82, 0.8, 0.82),
    { top: 5, sides: 0.4, back: 0.5, lift: 0.4, sweep: "side", part: "side", fade: true }, ["office", "party", "smart-casual", "formal"],
    "Skin fade, a razor-shaved part line, 4–6 cm on top combed over.", "Comb across from the part with pomade; have the part re-shaved every couple of weeks.", "Water-based pomade"),
  H("frohawk", "Frohawk", "male", 4, "medium", ["coily", "curly"], f(0.84, 0.88, 0.84, 0.52, 0.48, 0.7, 0.66, 0.84),
    { top: 5, sides: 0.3, back: 0.6, lift: 0.7, sweep: "up", texture: "coily", fade: true, ridge: true, strip: 0.03 }, ["streetwear", "party"],
    "Burst fade, a 4–6 cm strip of coils from the forehead to the nape.", "Pick the strip up and shape it with your hands.", "Afro pick, leave-in"),
  H("short-pomp", "Short Pompadour", "male", 5, "medium", SW, f(0.9, 0.9, 0.9, 0.5, 0.42, 0.68, 0.7, 0.88),
    { top: 6, sides: 0.8, back: 1, lift: 0.85, sweep: "back", fade: true }, ["party", "smart-casual", "office"],
    "Mid fade, 5–7 cm on top swept up and back into a low crest.", "Blow-dry up and back over a round brush; comb pomade through.", "Pomade, blow-dryer"),
  H("short-slick", "Short Slick Back", "male", 5, "medium", SW, f(0.9, 0.7, 0.9, 0.66, 0.56, 0.86, 0.86, 0.74),
    { top: 6, sides: 1, back: 1.2, lift: 0.2, sweep: "back", fade: true, shine: 0.6 }, ["formal", "office", "party"],
    "5–7 cm on top combed straight back, low taper on the sides.", "Comb pomade through damp hair straight back.", "Water-based pomade"),
  H("side-fringe", "Side-swept Fringe", "male", 5, "low", SW, f(0.88, 0.62, 0.86, 0.9, 0.92, 0.88, 0.88, 0.68),
    { top: 6, sides: 1.2, back: 1.2, fringe: 0.6, sweep: "side", part: "side", layers: 0.3 }, ["casual", "smart-casual", "streetwear"],
    "5–7 cm on top with the fringe left long and swept to one side, soft taper.", "Blow-dry the fringe across, finish with a little cream.", "Light cream"),
  H("middle-part-crop", "Short Middle Part", "male", 5, "low", SW, f(0.88, 0.5, 0.82, 0.86, 0.88, 0.88, 0.84, 0.62),
    { top: 6, sides: 1.4, back: 1.4, fringe: 0.45, sweep: "center", part: "center", layers: 0.3 }, ["casual", "smart-casual", "streetwear"],
    "5–7 cm on top split in the middle, soft taper on the sides.", "Blow-dry each side away from the part.", "Texture spray"),
  H("messy-quiff", "Messy Quiff", "male", 6, "low", SW, f(0.9, 0.88, 0.88, 0.6, 0.5, 0.78, 0.78, 0.86),
    { top: 7, sides: 1.2, back: 1.2, lift: 0.7, sweep: "messy", layers: 0.6, fade: true }, ["casual", "party", "streetwear", "smart-casual"],
    "6–8 cm of textured length on top, low fade, the front left longest.", "Rough-dry upwards with your fingers, then twist pieces with clay.", "Matte clay, sea-salt spray"),
  H("curly-fringe", "Curly Fringe", "male", 6, "low", ["curly", "wavy", "coily"], f(0.88, 0.66, 0.86, 0.9, 0.92, 0.88, 0.88, 0.74),
    { top: 7, sides: 1, back: 1, fringe: 0.7, sweep: "forward", texture: "curly", fade: true }, ["casual", "streetwear", "party"],
    "6–8 cm of curls on top falling onto the forehead, low fade on the sides.", "Curl cream on wet hair, scrunch and diffuse on low.", "Curl cream, diffuser"),
  H("korean-perm", "Korean Down Perm", "male", 7, "medium", SW, f(0.9, 0.62, 0.86, 0.9, 0.92, 0.88, 0.88, 0.7),
    { top: 8, sides: 1.5, back: 1.5, fringe: 0.75, sweep: "forward", texture: "wavy", layers: 0.6 }, ["casual", "smart-casual", "streetwear"],
    "Soft perm through 7–9 cm on top with the fringe falling forward; sides pressed down and tapered.", "Scrunch a little cream through damp hair and let the waves set.", "Light cream"),
  H("brushed-back", "Brushed Back", "male", 8, "medium", SW, f(0.9, 0.72, 0.9, 0.7, 0.6, 0.86, 0.86, 0.76),
    { top: 9, sides: 2, back: 2.5, lift: 0.4, sweep: "back" }, ["smart-casual", "office", "party", "formal"],
    "8–10 cm on top, scissor-cut sides left a little full, everything brushed back.", "Blow-dry back with a brush, then a little cream for a soft hold.", "Light cream, blow-dryer"),
  H("shag-m", "Men's Shag", "male", 10, "low", ALL, f(0.88, 0.6, 0.88, 0.86, 0.86, 0.86, 0.86, 0.7),
    { top: 10, sides: 7, back: 11, fringe: 0.6, sweep: "messy", layers: 0.9 }, ["casual", "streetwear", "boho", "party"],
    "Choppy layers all over, a curtain fringe, length kept over the ears and at the nape.", "Sea-salt spray, rough-dry, let it fall where it wants.", "Sea-salt spray"),

  // Feminine
  H("buzzed-pixie", "Buzzed Pixie", "female", 2, "low", ALL, f(0.9, 0.4, 0.62, 0.66, 0.66, 0.88, 0.86, 0.52),
    { top: 2.5, sides: 0.8, back: 0.8, fringe: 0.3, sweep: "forward", fade: true }, ["casual", "streetwear", "party"],
    "Clipper-short sides and back, a little length on top to soften.", "Rub a dab of pomade through for shine.", "Pomade"),
  H("pixie", "Pixie Cut", "female", 5, "medium", ["straight", "wavy", "curly"], f(0.9, 0.44, 0.52, 0.72, 0.66, 0.92, 0.88, 0.6),
    { top: 6, sides: 1.6, back: 1.8, fringe: 0.6, sweep: "side", part: "side", layers: 0.5 }, ["casual", "office", "party", "smart-casual"],
    "Short tapered back and sides, longer piecey top swept to one side.", "Piece out the fringe with wax and sweep it to the side.", "Pomade or wax"),
  H("bixie", "Bixie (Bob-Pixie)", "female", 10, "medium", ["straight", "wavy", "curly"], f(0.9, 0.56, 0.66, 0.84, 0.82, 0.9, 0.88, 0.66),
    { top: 10, sides: 8, back: 6, fringe: 0.6, sweep: "side", part: "side", layers: 0.7 }, ["casual", "office", "streetwear"],
    "Shaggy cross between a pixie and a bob, ear-length with soft layers.", "Rough-dry with mousse, flip the ends with fingers.", "Mousse"),
  H("french-bob", "French Bob with Bangs", "female", 15, "medium", SW, f(0.88, 0.46, 0.62, 0.92, 0.94, 0.88, 0.86, 0.56),
    { top: 15, sides: 15, back: 14, bangs: 0.9, fringe: 0.9, sweep: "forward", layers: 0.2 }, ["smart-casual", "party", "office", "casual"],
    "Jaw-length blunt bob with eyebrow-skimming bangs.", "Blow-dry the bangs flat with a round brush; leave the ends undone.", "Volumising mousse"),
  H("bob", "Chin-length Bob", "female", 20, "medium", SW, f(0.9, 0.5, 0.6, 0.86, 0.88, 0.92, 0.9, 0.5),
    { top: 20, sides: 20, back: 17, sweep: "side", part: "side", layers: 0.1 }, ["office", "formal", "smart-casual", "party"],
    "Blunt chin-length bob, slight graduation at the back.", "Smooth with a round brush, tuck one side behind the ear.", "Volumising mousse"),
  H("shag", "Layered Shag", "female", 20, "low", ALL, f(0.9, 0.66, 0.9, 0.86, 0.86, 0.86, 0.86, 0.72),
    { top: 16, sides: 20, back: 22, fringe: 0.6, sweep: "messy", part: "center", layers: 1 }, ["casual", "streetwear", "boho", "party"],
    "Lots of choppy layers, curtain fringe, length around the collarbone.", "Diffuse or scrunch with mousse; let it be messy.", "Mousse, texture spray"),
  H("wolf-cut", "Wolf Cut", "female", 20, "low", ALL, f(0.86, 0.6, 0.86, 0.86, 0.86, 0.86, 0.86, 0.7),
    { top: 12, sides: 18, back: 26, fringe: 0.7, sweep: "messy", layers: 1 }, ["streetwear", "casual", "party"],
    "Heavy crown layers, curtain bangs, longer wispy ends at the back.", "Scrunch with mousse, air-dry, flick the ends out.", "Mousse"),
  H("afro-puff", "Afro Puff", "female", 12, "low", ["coily", "curly"], f(0.9, 0.82, 0.86, 0.68, 0.6, 0.86, 0.84, 0.86),
    { top: 14, sides: 2, back: 2, sweep: "back", tie: "puff", texture: "coily" }, ["casual", "party", "streetwear", "sporty"],
    "Any length that gathers — keep edges moisturised.", "Smooth the edges with gel, gather high with a scrunchie and fluff out.", "Edge gel, satin scrunchie"),
  H("defined-curls", "Defined Curls", "female", 20, "medium", ["curly", "coily"], f(0.92, 0.82, 0.9, 0.86, 0.84, 0.88, 0.88, 0.84),
    { top: 18, sides: 20, back: 22, sweep: "none", part: "center", texture: "curly", layers: 0.6 }, ["casual", "party", "boho", "office"],
    "Dry cut (DevaCut-style), shaped round with layers to avoid a triangle silhouette.", "Apply curl cream and gel on soaking-wet hair, diffuse, scrunch out the crunch.", "Curl cream, gel, diffuser"),
  H("lob", "Textured Lob", "female", 26, "low", ["straight", "wavy", "curly"], f(0.92, 0.86, 0.88, 0.84, 0.8, 0.88, 0.86, 0.78),
    { top: 26, sides: 26, back: 26, sweep: "side", part: "side", layers: 0.4, texture: "wavy" }, ["casual", "office", "smart-casual", "party"],
    "Collarbone-length cut, slightly longer at the front, soft internal layers.", "Flat-iron loose bends, leaving the ends straight.", "Sea-salt spray"),
  H("box-braids", "Box Braids", "female", 10, "low", ["coily", "curly"], f(0.9, 0.84, 0.88, 0.82, 0.78, 0.86, 0.86, 0.84),
    { top: 40, sides: 40, back: 44, sweep: "back", part: "center", texture: "braids" }, ["casual", "party", "ethnic", "streetwear", "office"],
    "Medium box braids to mid-back (extensions add length).", "Wear down, half-up or in a high bun; oil the scalp weekly.", "Scalp oil, edge brush"),
  H("half-up", "Half-up Half-down", "female", 28, "low", ALL, f(0.92, 0.78, 0.88, 0.8, 0.78, 0.88, 0.86, 0.82),
    { top: 30, sides: 30, back: 32, sweep: "back", tie: "half-up", layers: 0.3 }, ["party", "ethnic", "smart-casual", "casual"],
    "Any length past the shoulders with soft layers.", "Pull the top section back, twist and pin; leave the rest down.", "Claw clip or bobby pins"),
  H("low-bun", "Sleek Low Bun", "female", 25, "low", ALL, f(0.92, 0.7, 0.8, 0.72, 0.62, 0.86, 0.84, 0.66),
    { top: 30, sides: 30, back: 30, sweep: "back", part: "center", tie: "bun-low", shine: 0.7 }, ["formal", "office", "ethnic", "party"],
    "Any length that reaches the nape.", "Gel a centre part, brush back tight and coil a bun at the nape.", "Gel, bun pins"),
  H("high-pony", "High Ponytail", "female", 25, "low", ALL, f(0.92, 0.86, 0.76, 0.6, 0.5, 0.86, 0.88, 0.8),
    { top: 34, sides: 34, back: 34, sweep: "back", tie: "pony-high" }, ["sporty", "casual", "party", "office"],
    "Works on any long cut — keep some face-framing strands out.", "Brush up to the crown, tie, wrap a strand around the band.", "Smoothing balm, strong hair tie"),
  H("low-pony", "Low Ponytail", "female", 25, "low", ALL, f(0.9, 0.72, 0.82, 0.78, 0.72, 0.84, 0.84, 0.72),
    { top: 34, sides: 34, back: 34, sweep: "back", part: "side", tie: "pony-low" }, ["office", "formal", "casual"],
    "Any length past the shoulders.", "Side part, smooth back, tie at the nape.", "Smoothing balm"),
  H("messy-bun", "Messy Bun", "female", 25, "low", ALL, f(0.9, 0.84, 0.8, 0.6, 0.5, 0.82, 0.86, 0.8),
    { top: 32, sides: 32, back: 32, sweep: "back", tie: "bun-top", layers: 0.5 }, ["casual", "sporty", "streetwear"],
    "Any long length — pull out tendrils around the face.", "Flip over, gather loosely at the crown, twist and clip.", "Dry shampoo, claw clip"),
  H("beach-waves", "Shoulder Beach Waves", "female", 28, "low", ["wavy", "straight", "curly"], f(0.92, 0.76, 0.92, 0.88, 0.84, 0.88, 0.86, 0.76),
    { top: 30, sides: 30, back: 32, sweep: "side", part: "side", texture: "wavy", layers: 0.5 }, ["casual", "boho", "party"],
    "Shoulder length with invisible long layers.", "Braid damp hair overnight or flat-iron bends; finish with salt spray.", "Sea-salt spray"),
  H("braids-two", "Two Dutch Braids", "female", 30, "medium", ALL, f(0.9, 0.82, 0.84, 0.72, 0.66, 0.86, 0.88, 0.8),
    { top: 38, sides: 38, back: 38, sweep: "back", part: "center", tie: "braids-two" }, ["sporty", "casual", "streetwear"],
    "Any length past the shoulders.", "Centre part, Dutch-braid each side from the hairline to the ends.", "Texture spray, clear elastics"),
  H("braid", "Side Braid", "female", 35, "low", ALL, f(0.88, 0.8, 0.86, 0.82, 0.8, 0.84, 0.82, 0.8),
    { top: 42, sides: 42, back: 42, sweep: "side", part: "side", tie: "braid-side" }, ["ethnic", "casual", "boho", "party"],
    "Long layers so the braid tapers naturally; loosen the braid for volume.", "Gather over one shoulder, braid loosely and pancake the loops.", "Texture spray, clear elastic"),
  H("curtain-bangs", "Curtain Bangs & Layers", "female", 35, "medium", SW, f(0.88, 0.7, 0.92, 0.94, 0.96, 0.9, 0.84, 0.76),
    { top: 40, sides: 40, back: 42, fringe: 0.55, sweep: "center", part: "center", layers: 0.7 }, ["casual", "smart-casual", "party", "office"],
    "Centre-parted bangs that sweep to the cheekbones, long blended layers.", "Round-brush the bangs away from the face; loose bends through the lengths.", "Round brush, dry shampoo"),
  H("blunt-bangs", "Long with Blunt Bangs", "female", 35, "medium", SW, f(0.84, 0.5, 0.78, 0.94, 0.95, 0.86, 0.86, 0.6),
    { top: 42, sides: 42, back: 44, bangs: 1, fringe: 1, sweep: "forward", layers: 0.1 }, ["party", "smart-casual", "casual"],
    "Heavy eyebrow-length bangs with one-length hair past the shoulders.", "Blow-dry bangs flat; straighten the lengths.", "Smoothing serum"),
  H("long-waves", "Long Soft Waves", "female", 40, "medium", SW, f(0.94, 0.72, 0.92, 0.9, 0.88, 0.88, 0.88, 0.78),
    { top: 45, sides: 45, back: 48, sweep: "side", part: "side", texture: "wavy", layers: 0.5 }, ["party", "ethnic", "smart-casual", "casual"],
    "Long layers starting below the chin, face-framing pieces at the cheekbones.", "Curl away from the face in big sections, brush out with fingers.", "Heat protectant, texturising spray"),
  H("butterfly", "Butterfly Layers", "female", 38, "medium", SW, f(0.92, 0.82, 0.92, 0.88, 0.86, 0.88, 0.88, 0.8),
    { top: 42, sides: 40, back: 46, fringe: 0.4, sweep: "center", part: "center", layers: 0.9 }, ["party", "smart-casual", "casual"],
    "Short face-framing layers around the cheekbones blended into long lengths.", "Round-brush blow-out, flicking the front layers outward.", "Round brush, heat protectant"),
  H("sleek-straight", "Sleek Long Straight", "female", 40, "medium", SW, f(0.9, 0.88, 0.7, 0.58, 0.52, 0.8, 0.76, 0.62),
    { top: 48, sides: 48, back: 50, sweep: "none", part: "center", shine: 0.8 }, ["formal", "office", "party", "ethnic"],
    "One length or minimal layers past the shoulders, centre or side part.", "Flat-iron in small sections; finish with a drop of serum.", "Smoothing serum, flat iron"),
  H("ballerina-bun", "Ballerina Top Bun", "female", 30, "medium", ALL, f(0.92, 0.84, 0.78, 0.56, 0.5, 0.86, 0.86, 0.82),
    { top: 40, sides: 40, back: 40, sweep: "back", tie: "bun-top", shine: 0.6 }, ["formal", "party", "ethnic"],
    "Any long length; a donut makes it fuller.", "Sleek high pony, wrap around a donut, pin and spray.", "Gel, bun donut, pins"),
  H("pixie-undercut", "Undercut Pixie", "female", 5, "medium", ["straight", "wavy", "curly"], f(0.88, 0.6, 0.62, 0.72, 0.66, 0.9, 0.86, 0.66),
    { top: 8, sides: 0.5, back: 0.7, fringe: 0.55, sweep: "side", part: "side", fade: true, layers: 0.5 }, ["streetwear", "party", "casual"],
    "Clippered sides and nape under a long piecey top swept over to one side.", "Sweep the top over with a little pomade; flip it to show the undercut.", "Pomade"),
  H("shaggy-bob", "Shaggy Bob", "female", 13, "low", ALL, f(0.9, 0.62, 0.86, 0.88, 0.88, 0.86, 0.86, 0.68),
    { top: 14, sides: 17, back: 16, fringe: 0.6, sweep: "messy", part: "center", layers: 0.9 }, ["casual", "streetwear", "boho"],
    "Jaw-length bob with lots of choppy layers and a soft curtain fringe.", "Scrunch mousse through damp hair and rough-dry with your fingers.", "Mousse, texture spray"),
  H("curly-shag", "Curly Shag", "female", 16, "low", ["curly", "coily", "wavy"], f(0.92, 0.72, 0.9, 0.86, 0.86, 0.88, 0.88, 0.74),
    { top: 15, sides: 20, back: 22, fringe: 0.55, sweep: "messy", texture: "curly", layers: 1 }, ["casual", "boho", "streetwear", "party"],
    "Dry-cut curls in short crown layers with a curly fringe.", "Rake curl cream through wet hair and diffuse on low.", "Curl cream, diffuser"),
  H("space-buns", "Space Buns", "female", 22, "low", ALL, f(0.9, 0.84, 0.82, 0.62, 0.54, 0.84, 0.86, 0.82),
    { top: 32, sides: 32, back: 32, sweep: "back", part: "center", tie: "buns-two" }, ["party", "casual", "streetwear"],
    "Any length past the chin — layers are fine.", "Centre part, two high ponytails, twist each into a bun and pin.", "Hair ties, bobby pins"),
  H("silk-press", "Silk Press", "female", 30, "high", ["coily", "curly"], f(0.9, 0.86, 0.72, 0.6, 0.54, 0.82, 0.78, 0.64),
    { top: 42, sides: 42, back: 44, sweep: "none", part: "center", shine: 0.9, texture: "straight" }, ["formal", "party", "office"],
    "Trim the ends, then a silk press: wash, blow-out and flat-iron in small sections.", "Wrap it at night under a silk scarf; keep it away from humidity.", "Heat protectant, silk scarf"),
  H("hime", "Hime Cut", "female", 35, "high", SW, f(0.86, 0.56, 0.8, 0.9, 0.92, 0.82, 0.86, 0.6),
    { top: 44, sides: 22, back: 48, bangs: 1, fringe: 1, sweep: "forward", part: "center", layers: 0.1, shine: 0.6 }, ["party", "streetwear", "smart-casual"],
    "Blunt bangs, cheek-length side locks cut straight, long one-length back.", "Flat-iron the side locks and bangs straight; keep the ends blunt.", "Smoothing serum, flat iron"),
  H("curly-pixie", "Curly Pixie", "female", 4, "low", ["curly", "coily", "wavy"], f(0.9, 0.5, 0.62, 0.74, 0.7, 0.9, 0.88, 0.66),
    { top: 5, sides: 1.5, back: 1.5, fringe: 0.4, sweep: "none", texture: "curly", layers: 0.4 }, ["casual", "party", "smart-casual"],
    "Short tapered back and sides, 4–6 cm of curls on top cut dry.", "Scrunch curl cream into wet hair and air-dry.", "Curl cream"),
  H("long-pixie", "Long Pixie", "female", 7, "medium", SW, f(0.9, 0.56, 0.66, 0.82, 0.8, 0.9, 0.88, 0.64),
    { top: 8, sides: 3, back: 2.5, fringe: 0.7, sweep: "side", part: "side", layers: 0.6 }, ["casual", "office", "party", "smart-casual"],
    "Pixie with 7–9 cm on top and a long side-swept fringe, soft nape.", "Blow-dry the fringe across, piece the ends with a little wax.", "Light wax"),
];

// Longest length (cm) at which each cut still reads as itself — longer and it needs a trim to get back to it.
const HAIR_MAX = {
  shaved: 0.3, buzz: 1.6, "crew-cut": 4, caesar: 4, "textured-crop": 5, "ivy-league": 6, spiky: 6, "faux-hawk": 8, "side-part": 8,
  "curly-taper": 9, "short-afro": 7, "high-top": 12, "comb-over-fade": 9, quiff: 10, "messy-fringe": 11, pompadour: 14, "slick-back": 16,
  "modern-mullet": 18, curtains: 16, "wolf-cut-m": 20, "bro-flow": 22, twists: 15, "locs-m": 60, "man-bun": 40, "surfer-waves": 26, "long-flow": 40,
  "360-waves": 2.5, edgar: 5.5, "flat-top": 7, "brush-up": 8, mohawk: 10, undercut: 12, "two-block": 13, comma: 13,
  "buzzed-pixie": 4, pixie: 8, bixie: 13, "french-bob": 19, bob: 24, shag: 32, "wolf-cut": 34, "afro-puff": 40, "defined-curls": 45, lob: 30,
  "box-braids": 60, "half-up": 60, "low-bun": 60, "high-pony": 60, "low-pony": 60, "messy-bun": 60, "beach-waves": 35, "braids-two": 60,
  braid: 60, "curtain-bangs": 55, "blunt-bangs": 55, "long-waves": 60, butterfly: 55, "sleek-straight": 60, "ballerina-bun": 60,
  "pixie-undercut": 11, "shaggy-bob": 22, "curly-shag": 30, "space-buns": 60, "silk-press": 60, hime: 60,
  induction: 0.6, "buzz-lineup": 1.2, butch: 2.2, "brush-cut": 3, "high-tight": 3.5, princeton: 5.5, "short-side-part": 5.5, "messy-crop": 6,
  "burst-crop": 6, "short-curly-crop": 6.5, "sponge-curls": 5, "short-quiff": 7, "textured-fringe": 7.5, "hard-part": 8, frohawk: 8,
  "short-pomp": 8.5, "short-slick": 8.5, "side-fringe": 9, "middle-part-crop": 9, "messy-quiff": 10, "curly-fringe": 10, "korean-perm": 12,
  "brushed-back": 13, "shag-m": 16, "curly-pixie": 8, "long-pixie": 11,
};
// The fade each cut is usually asked for (cuts without short sides can't take one).
const HAIR_DEFAULT_FADE = {
  "crew-cut": "low", caesar: "low", "textured-crop": "skin", spiky: "mid", "faux-hawk": "mid", "curly-taper": "low-taper", "high-top": "skin",
  "comb-over-fade": "skin", quiff: "mid", pompadour: "high", "slick-back": "undercut", "modern-mullet": "burst", twists: "low-taper",
  "man-bun": "undercut", "buzzed-pixie": "low-taper", "360-waves": "low-taper", edgar: "high", "flat-top": "skin", "brush-up": "mid",
  mohawk: "burst", undercut: "undercut", "pixie-undercut": "undercut",
  "buzz-lineup": "low", "brush-cut": "low", "high-tight": "high", "short-side-part": "low-taper", "messy-crop": "low", "burst-crop": "burst",
  "short-curly-crop": "mid", "sponge-curls": "high-taper", "short-quiff": "low", "textured-fringe": "mid", "hard-part": "skin", frohawk: "burst",
  "short-pomp": "mid", "short-slick": "low-taper", "messy-quiff": "low", "curly-fringe": "low",
};
for (const h of HAIR_STYLES) {
  h.max = HAIR_MAX[h.id] ?? Math.round(h.min * 1.6);
  h.fadeable = h.r.sides <= 3.5 && !["shaved", "locs-m", "box-braids"].includes(h.id);
  h.defaultFade = h.fadeable ? HAIR_DEFAULT_FADE[h.id] || (h.r.fade ? "mid" : "none") : "none";
}

// ─── Beard styles ─────────────────────────────────────────────────────────────
// min: length needed (mm) · zones (0–1 × length): moustache, chin, jaw, cheeks, sideburns, soul, neck
// shape: round | square | point | wide | fork · tache (moustache ends): under 1 pencil-thin, 2 horseshoe bars to the
// jaw, 3 handlebar curls, 4 Fu Manchu strands hanging past the chin, 5 drawn out sideways to points

const B = (id, name, min, growth, maintenance, fit, zones, shape, vibe, ask, howTo) => ({ id, name, min, growth, maintenance, fit, zones, shape, vibe, ask, howTo });

export const BEARD_STYLES = [
  B("none", "Clean Shave", 0, "none", "high", f(0.9, 0.56, 0.86, 0.82, 0.8, 0.62, 0.66, 0.84), {}, null,
    ["formal", "office", "ethnic", "party", "casual"], "Shave with the grain after a hot towel; finish with an alcohol-free balm.", "Shave in the morning of the event for a crisp finish."),
  B("light-stubble", "Light Stubble", 1, "patchy", "medium", f(0.92, 0.82, 0.9, 0.86, 0.84, 0.84, 0.86, 0.84),
    { moustache: 1, chin: 1, jaw: 1, cheeks: 0.9, sideburns: 1, neck: 0.4 }, null,
    ["casual", "smart-casual", "streetwear", "office"], "Trimmer with no guard (0.5–1 mm) every 2 days.", "Run the trimmer at 1 mm and clean the neckline."),
  B("stubble", "Designer Stubble", 3, "patchy", "low", f(0.94, 0.84, 0.94, 0.9, 0.86, 0.86, 0.86, 0.82),
    { moustache: 1, chin: 1, jaw: 1, cheeks: 0.85, sideburns: 1, neck: 0.25 }, null,
    ["casual", "smart-casual", "office", "party", "streetwear"], "Trim to 3–5 mm every 3 days; clean the neckline two fingers above the Adam's apple.", "Even it out at 3 mm and sharpen the cheek line."),
  B("heavy-stubble", "Heavy Stubble", 6, "medium", "low", f(0.92, 0.86, 0.92, 0.9, 0.88, 0.86, 0.86, 0.8),
    { moustache: 1, chin: 1, jaw: 1, cheeks: 0.8, sideburns: 1, neck: 0.1 }, null,
    ["casual", "smart-casual", "streetwear", "party"], "Let it reach 5–7 mm, then keep it at that length with a guarded trimmer.", "Trim to 6 mm, keep the cheek line natural."),
  B("chin-strap", "Chin Strap", 4, "medium", "high", f(0.84, 0.86, 0.82, 0.7, 0.64, 0.8, 0.78, 0.6),
    { chin: 1, jaw: 1, sideburns: 1, cheeks: 0, moustache: 0 }, "square",
    ["streetwear", "party", "casual"], "A 1–2 cm band following the jawline from sideburn to sideburn, no moustache.", "Re-trace the top and bottom edges with a detailer every 2 days."),
  B("goatee", "Goatee", 6, "patchy", "medium", f(0.84, 0.92, 0.88, 0.7, 0.54, 0.74, 0.76, 0.64),
    { chin: 1, soul: 1, moustache: 0.9 }, "round",
    ["casual", "streetwear", "party"], "Chin beard the width of the mouth corners joined to the moustache; clean cheeks.", "Keep cheeks shaved, trim the chin to 6–10 mm."),
  B("circle", "Circle Beard", 6, "medium", "medium", f(0.86, 0.74, 0.94, 0.86, 0.86, 0.76, 0.78, 0.7),
    { chin: 1, soul: 1, moustache: 1 }, "round",
    ["office", "smart-casual", "casual"], "Moustache connected to a rounded chin patch; keep it short and even.", "Trim to 6 mm and round off the corners."),
  B("van-dyke", "Van Dyke", 10, "medium", "high", f(0.86, 0.9, 0.9, 0.7, 0.58, 0.82, 0.82, 0.66),
    { chin: 1.2, soul: 1, moustache: 1, tacheGap: 1 }, "point",
    ["party", "smart-casual", "ethnic"], "Pointed chin beard plus a detached moustache; shave the cheeks.", "Shape the chin into a point; keep a clear gap at the mouth corners."),
  B("balbo", "Balbo", 10, "medium", "high", f(0.86, 0.9, 0.9, 0.74, 0.6, 0.86, 0.84, 0.68),
    { chin: 1, jaw: 0.4, soul: 1, moustache: 1, tacheGap: 1 }, "square",
    ["party", "smart-casual", "office"], "Floating moustache + chin beard without sideburns; anchors a soft jaw.", "Trim the chin at 8–10 mm, keep the moustache separate."),
  B("anchor", "Anchor Beard", 8, "medium", "high", f(0.84, 0.92, 0.92, 0.72, 0.58, 0.78, 0.8, 0.62),
    { chin: 1.1, jaw: 0.3, moustache: 0.7, tache: 0.5 }, "point",
    ["party", "streetwear", "smart-casual"], "Pointed beard tracing the jaw plus a pencil moustache, no sideburns.", "Point the chin and trim the moustache thin."),
  B("short-boxed", "Short Boxed Beard", 8, "medium", "medium", f(0.92, 0.95, 0.84, 0.76, 0.62, 0.84, 0.86, 0.66),
    { moustache: 1, chin: 1.1, jaw: 1, cheeks: 0.9, sideburns: 1, neck: 0 }, "square",
    ["office", "formal", "smart-casual", "ethnic", "party"], "Keep sides at 6–9 mm and the chin slightly longer; sharp cheek line.", "Sides at 6 mm, chin at 9 mm, razor-sharp cheek and neck lines."),
  B("corporate", "Corporate Beard", 12, "full", "medium", f(0.92, 0.84, 0.9, 0.84, 0.78, 0.88, 0.88, 0.7),
    { moustache: 1, chin: 1, jaw: 1, cheeks: 1, sideburns: 1 }, "round",
    ["office", "formal", "ethnic", "smart-casual"], "Even 10–15 mm full beard with a tidy, natural cheek line.", "Comb down, trim stray hairs, add a drop of beard oil."),
  B("mutton-chops", "Mutton Chops", 12, "full", "medium", f(0.78, 0.7, 0.72, 0.84, 0.86, 0.74, 0.76, 0.5),
    { sideburns: 1.2, cheeks: 1, jaw: 0.9, moustache: 0.9, chin: 0 }, "wide",
    ["streetwear", "party", "vintage"], "Broad sideburns down to the jaw, joined to the moustache, shaved chin.", "Shave the chin daily and keep the chops even."),
  B("full", "Full Beard", 25, "full", "medium", f(0.88, 0.6, 0.84, 0.86, 0.9, 0.92, 0.9, 0.62),
    { moustache: 1, chin: 1.2, jaw: 1, cheeks: 1, sideburns: 1, neck: 0.1 }, "round",
    ["casual", "ethnic", "smart-casual", "party", "office"], "Grow 6–8 weeks, then shape — fuller at the chin, tighter on the cheeks.", "Oil, brush downwards and trim the moustache off the lip."),
  B("ducktail", "Ducktail", 30, "full", "medium", f(0.88, 0.84, 0.88, 0.7, 0.62, 0.88, 0.86, 0.7),
    { moustache: 1, chin: 1.5, jaw: 0.8, cheeks: 0.7, sideburns: 0.8 }, "point",
    ["party", "smart-casual", "ethnic", "casual"], "Short sides, longer chin tapered to a point like a duck's tail.", "Brush down and trim the chin to a soft point."),
  B("verdi", "Verdi", 40, "full", "high", f(0.88, 0.74, 0.86, 0.82, 0.86, 0.9, 0.88, 0.62),
    { moustache: 1.1, chin: 1.25, jaw: 1, cheeks: 0.8, sideburns: 0.9, tache: 1 }, "round",
    ["formal", "party", "ethnic"], "Rounded beard no longer than 10 cm with a separate, styled moustache.", "Wax the moustache tips; brush the beard round."),
  B("garibaldi", "Garibaldi", 50, "full", "medium", f(0.86, 0.56, 0.84, 0.86, 0.88, 0.92, 0.9, 0.58),
    { moustache: 1, chin: 1.3, jaw: 1.1, cheeks: 1, sideburns: 1, neck: 0.3 }, "wide",
    ["casual", "boho", "ethnic"], "Wide, full beard with a rounded bottom, up to 20 cm; moustache blends in.", "Comb, oil, and only trim the outline."),
  B("bandholz", "Long Bandholz", 70, "full", "low", f(0.84, 0.66, 0.82, 0.74, 0.72, 0.92, 0.9, 0.56),
    { moustache: 1, chin: 1.5, jaw: 1, cheeks: 1, sideburns: 1, neck: 0.4 }, "point",
    ["casual", "boho", "streetwear"], "Let it grow 6+ months untrimmed; then shape the outline only.", "Wash, condition and oil daily; brush to keep the shape."),
  B("pencil", "Pencil Moustache", 3, "patchy", "high", f(0.82, 0.64, 0.82, 0.84, 0.84, 0.74, 0.72, 0.76),
    { tache: 0.5, moustache: 0.7 }, null,
    ["formal", "party", "vintage"], "A thin line just above the lip, shaved everywhere else.", "Trim the line every day with a detailer."),
  B("chevron", "Chevron Moustache", 8, "patchy", "medium", f(0.84, 0.62, 0.86, 0.86, 0.86, 0.66, 0.7, 0.74),
    { moustache: 1.3 }, null,
    ["casual", "vintage", "party"], "Thick moustache covering the top lip, trimmed to the mouth corners.", "Comb down and trim the bottom edge straight."),
  B("horseshoe", "Horseshoe Moustache", 15, "medium", "medium", f(0.82, 0.74, 0.84, 0.76, 0.72, 0.8, 0.78, 0.66),
    { moustache: 1.2, tache: 2 }, null,
    ["streetwear", "party", "vintage"], "Moustache with long bars running down to the jawline; shaved chin.", "Keep the bars an even width; shave the chin and cheeks."),
  B("handlebar", "Handlebar Moustache", 20, "medium", "high", f(0.84, 0.72, 0.84, 0.82, 0.8, 0.8, 0.8, 0.68),
    { moustache: 1.3, tache: 3 }, null,
    ["party", "vintage", "formal"], "Grow the moustache long, then wax the ends into upward curls.", "Warm the wax, twist the tips up and out."),
  B("beardstache", "Beardstache", 3, "medium", "medium", f(0.9, 0.84, 0.9, 0.86, 0.86, 0.86, 0.86, 0.8),
    { moustache: 3.2, chin: 1, jaw: 1, cheeks: 0.85, sideburns: 1, neck: 0.2 }, null,
    ["streetwear", "casual", "party"], "Keep the beard at 3–5 mm stubble but let the moustache grow full and thick.", "Trim the beard with a 4 mm guard; comb the moustache down and keep it off the lip."),
  B("soul-patch", "Soul Patch", 3, "patchy", "medium", f(0.8, 0.72, 0.8, 0.78, 0.74, 0.7, 0.72, 0.62),
    { soul: 1.2 }, null,
    ["streetwear", "vintage", "casual"], "A small patch under the lower lip; everything else shaved.", "Shave around it daily and keep it at 5–10 mm."),
  B("royale", "Royale", 6, "patchy", "high", f(0.86, 0.88, 0.88, 0.72, 0.6, 0.8, 0.8, 0.66),
    { chin: 1, moustache: 1, tacheGap: 1 }, "square",
    ["formal", "party", "vintage"], "A squared chin beard plus a separate moustache; cheeks and sideburns shaved.", "Keep a clear gap at the mouth corners and square off the chin."),
  B("extended-goatee", "Extended Goatee", 8, "medium", "medium", f(0.88, 0.92, 0.88, 0.72, 0.6, 0.82, 0.82, 0.66),
    { moustache: 1, chin: 1.1, soul: 1, jaw: 0.7, jawSpan: 0.95 }, "square",
    ["casual", "smart-casual", "party"], "A goatee widened past the mouth corners along the front of the jaw; shaved cheeks and sideburns.", "Keep the edges straight with a detailer; trim to 8–12 mm."),
  B("hollywoodian", "Hollywoodian", 8, "medium", "medium", f(0.88, 0.88, 0.9, 0.78, 0.68, 0.84, 0.84, 0.66),
    { moustache: 1, chin: 1.1, jaw: 1, cheeks: 0.5, soul: 1, jawSpan: 1.3 }, "square",
    ["smart-casual", "office", "party"], "A beard on the chin and jaw with a moustache, but no sideburns joining it to the hair.", "Shave the sideburns and upper cheeks; keep the jaw at 8–12 mm."),
  B("walrus", "Walrus Moustache", 15, "medium", "low", f(0.82, 0.74, 0.84, 0.84, 0.84, 0.76, 0.78, 0.7),
    { moustache: 1.5 }, null,
    ["vintage", "casual", "boho"], "A thick, bushy moustache that covers the top lip; chin and cheeks shaved.", "Comb it down daily and only trim stray hairs at the corners."),
  B("boxed", "Long Boxed Beard", 18, "full", "medium", f(0.9, 0.94, 0.82, 0.74, 0.6, 0.86, 0.86, 0.62),
    { moustache: 1, chin: 1.25, jaw: 1, cheeks: 0.9, sideburns: 0.9, neck: 0 }, "square",
    ["office", "smart-casual", "formal", "party"], "A squared-off beard 2–3 cm long with tight, short sides and a crisp cheek line.", "Brush down, trim the bottom straight across and keep the sides at 10 mm."),
  B("forked", "Forked Beard", 60, "full", "medium", f(0.84, 0.7, 0.8, 0.74, 0.72, 0.88, 0.86, 0.56),
    { moustache: 1, chin: 1.45, jaw: 1, cheeks: 1, sideburns: 1, neck: 0.3 }, "fork",
    ["boho", "vintage", "casual"], "Grow a long full beard, then shape the bottom into two points.", "Part the bottom in the middle with a comb; a little balm keeps the points apart."),
  B("strap-goatee", "Chin Strap & Goatee", 4, "medium", "high", f(0.86, 0.88, 0.84, 0.72, 0.64, 0.82, 0.8, 0.62),
    { chin: 1, jaw: 1, sideburns: 1, moustache: 1, soul: 1, cheeks: 0 }, "square",
    ["streetwear", "party", "casual"], "A thin band along the jaw joined to a goatee and moustache; cheeks shaved.", "Re-trace the jaw band and the goatee edges with a detailer every 2 days."),
  B("chin-puff", "Chin Puff", 5, "patchy", "medium", f(0.82, 0.84, 0.84, 0.74, 0.66, 0.74, 0.76, 0.6),
    { chin: 0.9, soul: 1 }, "round",
    ["casual", "streetwear", "vintage"], "A small rounded patch on the chin joined to a soul patch; no moustache.", "Shave everything else; trim the patch to 5–10 mm."),
  B("zappa", "Zappa", 8, "patchy", "medium", f(0.82, 0.76, 0.84, 0.82, 0.8, 0.76, 0.76, 0.68),
    { moustache: 1.3, soul: 1.2, tacheGap: 1 }, null,
    ["vintage", "streetwear", "party"], "A full moustache plus a soul patch, nothing joining them.", "Keep the chin and cheeks shaved; comb the moustache down."),
  B("imperial", "Imperial", 12, "medium", "high", f(0.84, 0.8, 0.86, 0.8, 0.76, 0.8, 0.8, 0.66),
    { moustache: 1.2, tache: 5, soul: 1.5, tacheGap: 1 }, "point",
    ["formal", "vintage", "party"], "A moustache with its ends drawn out to points plus a narrow tuft under the lower lip.", "Wax the moustache ends out sideways; keep the tuft narrow."),
  B("english", "English Moustache", 15, "medium", "high", f(0.84, 0.74, 0.84, 0.84, 0.82, 0.78, 0.78, 0.7),
    { moustache: 1.1, tache: 5 }, null,
    ["formal", "vintage", "party"], "A narrow moustache parted in the middle, its long ends pulled out sideways to points.", "Comb from the middle outwards, wax the ends straight out."),
  B("fu-manchu", "Fu Manchu", 20, "medium", "medium", f(0.8, 0.74, 0.82, 0.76, 0.7, 0.78, 0.76, 0.66),
    { moustache: 1.1, tache: 4 }, null,
    ["streetwear", "vintage", "party"], "A moustache whose ends grow from the mouth corners into long strands hanging past the chin.", "Shave the chin and cheeks; twist the strands with a little wax."),
  B("chin-curtain", "Chin Curtain", 10, "medium", "medium", f(0.84, 0.84, 0.82, 0.76, 0.7, 0.86, 0.84, 0.58),
    { chin: 1.2, jaw: 1, sideburns: 1, soul: 1, moustache: 0 }, "round",
    ["vintage", "casual", "boho"], "A beard along the jaw and chin from sideburn to sideburn with no moustache (the Lincoln).", "Shave the upper lip and cheeks; keep the jaw at 1–2 cm."),
  B("dutch", "Dutch Beard", 30, "full", "low", f(0.84, 0.64, 0.82, 0.82, 0.84, 0.9, 0.88, 0.58),
    { chin: 1.35, jaw: 1.1, cheeks: 1, sideburns: 1, soul: 1, neck: 0.25, moustache: 0 }, "wide",
    ["boho", "vintage", "casual"], "A long, wide full beard with the upper lip shaved.", "Shave the moustache daily; comb and oil the beard."),
  B("spade", "Spade Beard", 40, "full", "medium", f(0.86, 0.9, 0.82, 0.74, 0.66, 0.9, 0.88, 0.6),
    { moustache: 1, chin: 1.4, jaw: 1, cheeks: 0.9, sideburns: 0.9, neck: 0.2 }, "square",
    ["formal", "smart-casual", "boho"], "A long full beard trimmed to a flat, squared-off bottom like a spade.", "Brush down and trim the bottom straight across every couple of weeks."),
  B("lumberjack", "Lumberjack Beard", 30, "full", "low", f(0.86, 0.62, 0.84, 0.86, 0.88, 0.92, 0.9, 0.6),
    { moustache: 1.1, chin: 1.3, jaw: 1.15, cheeks: 1.05, sideburns: 1.05, neck: 0.35 }, "round",
    ["casual", "boho", "streetwear"], "Thick, full and only lightly shaped; length 3–6 cm, cheeks left natural.", "Wash, oil and brush daily; trim only the neckline and the moustache off the lip."),
];

// Longest length (mm) each beard style can be before it turns into a different style.
const BEARD_MAX = {
  none: 0, "light-stubble": 2, stubble: 5, "heavy-stubble": 9, "chin-strap": 10, goatee: 30, circle: 15, "van-dyke": 40, balbo: 25, anchor: 25,
  "short-boxed": 16, corporate: 25, "mutton-chops": 40, full: 50, ducktail: 60, verdi: 100, garibaldi: 200, bandholz: 200, pencil: 4, chevron: 20,
  horseshoe: 40, handlebar: 60, beardstache: 6, "soul-patch": 15, royale: 20, "extended-goatee": 25, hollywoodian: 25, walrus: 50, boxed: 35, forked: 200,
  "strap-goatee": 10, "chin-puff": 15, zappa: 25, imperial: 40, english: 50, "fu-manchu": 120, "chin-curtain": 40, dutch: 120, spade: 120,
  lumberjack: 80,
};
for (const b of BEARD_STYLES) {
  b.max = BEARD_MAX[b.id] ?? Math.round(b.min * 2);
  b.fadeable = (b.zones.sideburns || 0) > 0.5 && (b.zones.cheeks || 0) > 0.5;
}

// ─── Hair colours & skin tones ────────────────────────────────────────────────

export const HAIR_COLORS = [
  { hex: "#0f0c0c", name: "Jet black" },
  { hex: "#1e1410", name: "Natural black" },
  { hex: "#2a1a12", name: "Dark brown" },
  { hex: "#3e2618", name: "Espresso" },
  { hex: "#4a2f20", name: "Chestnut" },
  { hex: "#6b4128", name: "Mocha" },
  { hex: "#7a4b2a", name: "Caramel" },
  { hex: "#a86b3c", name: "Copper" },
  { hex: "#8c3a22", name: "Auburn" },
  { hex: "#c9a46a", name: "Honey blonde" },
  { hex: "#e0c48e", name: "Golden blonde" },
  { hex: "#ece0c8", name: "Platinum" },
  { hex: "#8b8d92", name: "Salt & pepper" },
  { hex: "#c9c9cc", name: "Silver" },
  { hex: "#5a2a4a", name: "Burgundy" },
  { hex: "#2a3a6a", name: "Midnight blue" },
];

// Monk Skin Tone scale (Google, CC-BY 4.0) × undertone. Warm shifts towards golden, cool towards rosy.
const MONK = ["#f6ede4", "#f3e7db", "#f7ead0", "#eadaba", "#d7bd96", "#a07e56", "#825c43", "#604134", "#3a312a", "#292420"];

function labToHex([L, a, b]) {
  let y = (L + 16) / 116;
  let x = a / 500 + y;
  let z = y - b / 200;
  const fi = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  [x, y, z] = [fi(x) * 0.95047, fi(y), fi(z) * 1.08883];
  const lin = [x * 3.2406 + y * -1.5372 + z * -0.4986, x * -0.9689 + y * 1.8758 + z * 0.0415, x * 0.0557 + y * -0.204 + z * 1.057];
  return rgbToHex(lin.map((c) => Math.round(255 * Math.max(0, Math.min(1, c > 0.0031308 ? 1.055 * c ** (1 / 2.4) - 0.055 : 12.92 * c)))));
}

const SHIFT = { warm: [-1.5, 5.5], neutral: [0, 0], cool: [3.5, -4.5] };
export const SKIN_TONES = MONK.flatMap((hex, i) => {
  const [L, a, b] = rgbToLab(hexToRgb(hex));
  return ["warm", "neutral", "cool"].map((undertone) => {
    const [da, db] = SHIFT[undertone];
    const k = 0.6 + i * 0.06;
    return { hex: undertone === "neutral" ? hex : labToHex([L, a + da * k, b + db * k]), depth: i + 1, undertone, label: `Monk ${i + 1} · ${undertone}` };
  });
});

export const hairStyle = (id) => HAIR_STYLES.find((h) => h.id === id) || null;
export const beardStyle = (id) => BEARD_STYLES.find((b) => b.id === id) || null;

// ─── Render recipes at any length (for the 3D "longer / shorter" preview) ─────

/**
 * A style's 3D recipe at `lengthCm` (its longest part). Shorter than the cut is a trim of the same shape;
 * longer is the cut growing out — every area gains the same length (hair grows evenly), so the fringe and
 * top get longer with the sides and back, and a fade grows out. `fade` overrides the style's usual fade.
 */
export function hairRecipe(style, lengthCm, hairType, fade) {
  const s = typeof style === "string" ? hairStyle(style) : style;
  if (!s) return { top: 4, sides: 1, back: 1, texture: hairType || "straight", fade: null };
  const fadeId = fade === undefined || fade === null ? s.defaultFade : s.fadeable ? fade : "none";
  const r = { ...s.r, texture: s.r.texture || hairType || "straight", fade: fadeId && fadeId !== "none" ? hairFade(fadeId) : null };
  if (lengthCm === undefined || lengthCm === null) return r;
  const longest = Math.max(r.top, r.sides, r.back, 0.01);
  const L = Math.max(0, lengthCm);
  let out;
  if (L <= longest) {
    const k = L / longest;
    out = { ...r, top: r.top * k, sides: r.sides * k, back: r.back * k };
  } else {
    const g = L - longest;
    out = { ...r, top: r.top + g, sides: r.sides + g, back: r.back + g, grown: g };
    if (out.fade && g > (out.fade.skin ? 1.2 : 2)) out.fade = null;
    if (r.flatTop && g > 2) out.flatTop = false;
    if (r.bangs && g > 6) out.bangs = 0;
    if (r.fringe) out.fringe = Math.min(1, r.fringe + g * 0.03);
    else if (["forward", "messy", "center", "none"].includes(r.sweep)) out.fringe = Math.min(0.9, smoothStep(4, 14, g) * 0.8);
    else if (out.top > 14) out.fringe = smoothStep(14, 26, out.top) * 0.5;
    if (r.lift) out.lift = r.lift * (1 - smoothStep(4, 16, g));
  }
  if (r.tie && L < (r.tie === "puff" ? 10 : 22)) out.tie = null;
  if (r.ridge && out.top < 3) out.ridge = false;
  if (out.top < 2) out.lift = 0;
  return out;
}

const smoothStep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A beard style rendered at `mm` (defaults to the style's own length), with an optional fade on the sides. */
export function beardRecipe(style, mm, fade) {
  const b = typeof style === "string" ? beardStyle(style) : style;
  if (!b || b.id === "none") return null;
  const len = mm ?? Math.max(b.min, Math.min(b.max, b.min * 1.15));
  if (len <= 0) return null;
  const fd = b.fadeable && fade ? beardFade(fade) : null;
  return { zones: b.zones, shape: b.shape, mm: len, fade: fd && fd.id !== "none" ? fd : null };
}

// ─── Length ranges ────────────────────────────────────────────────────────────

/**
 * Where a current length sits against a style's range: `now` (you can wear it today), `trim` (cut down to it)
 * or `grow` (wait `weeks`). Hair is in cm, beards in mm.
 */
export function lengthFit(style, current, kind = "hair") {
  if (!style || current === undefined || current === null || current === "") return { status: null };
  const c = Number(current);
  const hair = kind === "hair";
  const lo = style.min * 0.85 - (hair ? 0.1 : 0.5);
  const hi = style.max * 1.15 + (hair ? 0.2 : 0.5);
  if (c < lo) {
    const weeks = Math.max(1, Math.ceil((style.min - c) / (hair ? GROWTH.hairCmPerWeek : GROWTH.beardMmPerWeek)));
    return { status: "grow", weeks, delta: Math.round((style.min - c) * 10) / 10 };
  }
  if (c > hi) return { status: "trim", delta: Math.round((c - style.max) * 10) / 10 };
  return { status: "now" };
}

/** A length that suits the style, as close as possible to `current`. */
export const lengthFor = (style, current) => (current === undefined || current === null ? style.min : Math.min(style.max, Math.max(style.min, Number(current))));

/** Human range, e.g. "2–5 mm" or "under 0.3 cm". */
export function rangeLabel(style, kind = "hair") {
  const unit = kind === "hair" ? "cm" : "mm";
  if (!style.max) return kind === "hair" ? "shaved" : "clean shaven";
  if (!style.min) return `under ${style.max} ${unit}`;
  return style.max >= (kind === "hair" ? 60 : 200) ? `${style.min} ${unit}+` : `${style.min}–${style.max} ${unit}`;
}

const zoneOverlap = (a, b) => {
  const ka = Object.keys(a.zones || {}).filter((k) => a.zones[k] > 0 && k !== "tache");
  const kb = new Set(Object.keys(b.zones || {}).filter((k) => b.zones[k] > 0 && k !== "tache"));
  if (!ka.length && !kb.size) return 1;
  const inter = ka.filter((k) => kb.has(k)).length;
  return inter / (ka.length + kb.size - inter || 1);
};

/**
 * Keeps hair and beard styles consistent with the lengths someone has said they have (no "medium-length
 * stubble"): a style that can't exist at that length is swapped for the closest one that can.
 */
export function reconcileStyles({ hairStyle: hId, beardStyle: bId, gender = "male" }, { hairLength, beardLength } = {}) {
  const out = { hairStyle: hId, beardStyle: bId, changed: [] };
  const h = hairStyle(hId);
  if (h && hairLength !== undefined && lengthFit(h, hairLength, "hair").status !== "now") {
    const pool = HAIR_STYLES.filter((x) => (gender === "other" || x.gender === h.gender) && lengthFit(x, hairLength, "hair").status === "now");
    const sim = (x) => (x.r.sweep === h.r.sweep ? 0.3 : 0) + (x.r.part === h.r.part ? 0.15 : 0) + (Boolean(x.r.tie) === Boolean(h.r.tie) ? 0.2 : 0) - Math.abs(Math.log((x.min + 1) / (hairLength + 1))) * 0.2;
    const next = pool.sort((a, b) => sim(b) - sim(a))[0];
    if (next) {
      out.hairStyle = next.id;
      out.changed.push({ kind: "hair", from: h, to: next });
    }
  }
  if (gender !== "female" && beardLength !== undefined) {
    const b = beardStyle(bId || "none");
    if (b && lengthFit(b, beardLength, "beard").status !== "now") {
      const pool = BEARD_STYLES.filter((x) => lengthFit(x, beardLength, "beard").status === "now");
      const next = pool.sort((a, z) => zoneOverlap(z, b) - zoneOverlap(a, b) || z.fit.oval - a.fit.oval)[0];
      if (next) {
        out.beardStyle = next.id;
        out.changed.push({ kind: "beard", from: b, to: next });
      }
    }
  }
  return out;
}

/** The fade that flatters a face shape, and why. */
export function fadeFor(faceShape) {
  const map = {
    oval: ["mid", "Any fade works on an oval face — a mid fade is the most versatile."],
    round: ["high", "A high fade slims the sides so a round face looks longer."],
    square: ["mid", "A mid fade keeps the sides neat without making the jaw look boxier."],
    rectangle: ["low-taper", "Keep the sides fuller — a low taper avoids making a long face longer."],
    oblong: ["low-taper", "A low taper keeps width at the sides, which balances a long face."],
    heart: ["low", "A low fade keeps a little width by the ears to balance a narrower chin."],
    diamond: ["low-taper", "A low taper keeps some fullness by the temples, softening wide cheekbones."],
    triangle: ["temple", "Keep the sides fuller; a temple fade tidies the hairline without narrowing the top."],
  };
  const [id, why] = map[faceShape] || map.oval;
  return { ...hairFade(id), why };
}

// ─── Recommendations ──────────────────────────────────────────────────────────

const GROWTH_RANK = { none: 0, patchy: 1, medium: 2, full: 3 };
const MAINT_RANK = { low: 0, medium: 1, high: 2 };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

const months = (weeks) => (weeks >= 8 ? `${Math.round(weeks / 4.3)} months` : plural(weeks, "week"));

/** Ready / grow / trim info for a card, from `lengthFit`. */
function readiness(style, current, kind) {
  const fit = lengthFit(style, current, kind);
  const unit = kind === "hair" ? "cm" : "mm";
  if (!fit.status) return { ready: null, weeks: null, note: null, lengthStatus: null };
  if (fit.status === "grow") return { ready: false, weeks: fit.weeks, lengthStatus: "grow", note: `Grow about ${months(fit.weeks)} — needs ${rangeLabel(style, kind)}` };
  if (fit.status === "trim") {
    const big = fit.delta > (kind === "hair" ? 8 : 20);
    return { ready: true, weeks: 0, lengthStatus: "trim", note: style.max === 0 ? "Ready now — shave it off" : `Ready now — ${big ? "a big cut" : "a trim"} of about ${fit.delta} ${unit}` };
  }
  return { ready: true, weeks: 0, lengthStatus: "now", note: "Ready now at your current length" };
}

// How much someone's length plan cares about staying near their current length.
const PLANS = {
  keep: { now: 1, trim: 0.35, growWeeks: 20 },
  any: { now: 1, trim: 0.8, growWeeks: 40 },
  shorter: { now: 0.55, trim: 1, growWeeks: 12 },
  grow: { now: 0.6, trim: 0.2, growWeeks: 90, growBonus: true },
};
export const LENGTH_PLANS = [
  { id: "keep", label: "Keep my length" },
  { id: "any", label: "Open to anything" },
  { id: "shorter", label: "Go shorter" },
  { id: "grow", label: "Grow it out" },
];

function lengthScore(style, current, kind, plan) {
  const p = PLANS[plan] || PLANS.any;
  const fit = lengthFit(style, current, kind);
  if (!fit.status) return 0.75;
  if (fit.status === "now") return p.now;
  if (fit.status === "trim") return p.trim * (1 - Math.min(0.5, fit.delta / Math.max(4, Number(current)) * 0.6));
  const w = 1 - Math.min(1, fit.weeks / p.growWeeks);
  return p.growBonus ? 0.55 + 0.45 * w : w;
}

const textureScore = (h, hairType) => (h.hairTypes.includes(hairType) ? 1 : h.r.texture && h.r.texture !== hairType ? 0.3 : 0.15);
const effortScore = (styleMaint, maint) => 1 - Math.max(0, MAINT_RANK[styleMaint] - maint) * 0.45 - Math.max(0, maint - MAINT_RANK[styleMaint]) * 0.06;
const growthScore = (b, beardGrowth) => {
  const gap = GROWTH_RANK[b.growth] - (GROWTH_RANK[beardGrowth] ?? 2);
  return gap <= 0 ? 1 : gap === 1 ? 0.45 : gap === 2 ? 0.12 : 0;
};
const vibeScore = (s, prefs) => (prefs?.length ? Math.min(1, s.vibe.filter((v) => prefs.includes(v)).length / 2) : 0.5);

/**
 * Rank hair and beard styles for a grooming profile. The score mixes face-shape fit with everything else
 * someone tells us — hair texture, daily effort, beard growth, current length and length plan, and the
 * styles they like — so changing any input reorders the list. Each style lists the reasons behind its score.
 */
export function recommendGrooming({
  faceShape = "oval", gender = "male", hairType = "straight", beardGrowth = "medium", maintenance = "medium", hairLength, beardLength,
  plan = "any", stylePreference = [],
} = {}) {
  const shape = FACE_SHAPES[faceShape] ? faceShape : "oval";
  const maint = MAINT_RANK[maintenance] ?? 1;
  const hairPool = HAIR_STYLES.filter((h) => gender === "other" || h.gender === gender);
  const hair = hairPool
    .map((h) => {
      const parts = {
        face: h.fit[shape],
        texture: textureScore(h, hairType),
        effort: effortScore(h.maintenance, maint),
        length: lengthScore(h, hairLength, "hair", plan),
        vibe: vibeScore(h, stylePreference),
      };
      const score = parts.face * 0.42 + parts.texture * 0.2 + parts.effort * 0.12 + parts.length * 0.2 + parts.vibe * 0.06;
      const rd = readiness(h, hairLength, "hair");
      return { ...h, score: clamp01(score), parts, why: whyHair(h, shape, hairType), reasons: reasonsFor(h, parts, { shape, hairType, maintenance, kind: "hair", rd }), ...rd };
    })
    .sort((a, b) => b.score - a.score);

  const beards =
    gender === "female"
      ? []
      : BEARD_STYLES.map((b) => {
          const parts = {
            face: b.fit[shape],
            growth: growthScore(b, beardGrowth),
            effort: effortScore(b.maintenance, maint),
            length: lengthScore(b, beardLength, "beard", plan),
            vibe: vibeScore(b, stylePreference),
          };
          let score = parts.face * 0.38 + parts.growth * 0.26 + parts.effort * 0.1 + parts.length * 0.2 + parts.vibe * 0.06;
          if (beardGrowth === "none" && b.id === "none") score += 0.2;
          const rd = readiness(b, beardLength, "beard");
          return { ...b, score: clamp01(score), parts, why: whyBeard(b, shape, beardGrowth), reasons: reasonsFor(b, parts, { shape, beardGrowth, maintenance, kind: "beard", rd }), ...rd };
        }).sort((a, b) => b.score - a.score);

  return { faceShape: shape, info: FACE_SHAPES[shape], hair, beards, fade: fadeFor(shape) };
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Short labelled reasons (good and bad) behind a style's score, strongest first. */
function reasonsFor(s, parts, { shape, hairType, beardGrowth, maintenance, kind, rd }) {
  const out = [];
  const face = aFace(shape);
  if (parts.face >= 0.88) out.push({ good: true, text: `Flatters ${face}` });
  else if (parts.face < 0.65) out.push({ good: false, text: `Not ideal for ${face}` });
  if (kind === "hair") {
    if (parts.texture === 1) out.push({ good: true, text: `Works with ${hairType} hair` });
    else out.push({ good: false, text: `Made for ${s.hairTypes.join(" / ")} hair` });
  } else if (parts.growth < 1) out.push({ good: false, text: `Needs ${s.growth} growth (yours: ${beardGrowth})` });
  else if (s.growth !== "none") out.push({ good: true, text: `Your ${beardGrowth} growth can fill it` });
  if (parts.effort < 0.9) out.push({ good: false, text: `${s.maintenance === "high" ? "High" : "More"} upkeep than you want` });
  else if (s.maintenance === "low" && maintenance !== "high") out.push({ good: true, text: "Low upkeep" });
  if (rd.lengthStatus === "now") out.push({ good: true, text: "Your length now" });
  else if (rd.lengthStatus === "trim") out.push({ good: parts.length > 0.5, text: s.max === 0 ? "Shave to get it" : "Needs a cut" });
  else if (rd.lengthStatus === "grow") out.push({ good: parts.length > 0.6, text: `Grow ${months(rd.weeks)}` });
  return out.sort((a, b) => Number(b.good) - Number(a.good)).slice(0, 4);
}

const aFace = (shape) => {
  const l = FACE_SHAPES[shape].label.toLowerCase();
  return `${/^[aeiou]/.test(l) ? "an" : "a"} ${l} face`;
};

function whyHair(h, shape, hairType) {
  const fit = h.fit[shape];
  const shapeLabel = aFace(shape);
  if (!h.hairTypes.includes(hairType)) return `Better suited to ${h.hairTypes.join("/")} hair than your ${hairType} texture.`;
  if (fit >= 0.9) {
    if (shape === "round") return "Height on top and tight sides make a round face look longer.";
    if (shape === "oblong" || shape === "rectangle") return "Keeps height low and adds width — balances a longer face.";
    if (shape === "square") return "Complements a strong jaw without making the head look boxy.";
    if (shape === "heart") return "Softens a wider forehead and balances a slimmer chin.";
    if (shape === "diamond") return "Adds width at the forehead to balance high cheekbones.";
    if (shape === "triangle") return "Builds volume up top to balance a broader jaw.";
    return "Your balanced proportions carry this cut effortlessly.";
  }
  if (fit >= 0.78) return `A safe, flattering choice for ${shapeLabel}.`;
  if (fit >= 0.6) return `Works, but isn't the most flattering option for ${shapeLabel}.`;
  return `Tends to exaggerate ${shapeLabel} — try a top pick instead.`;
}

function whyBeard(b, shape, growth) {
  const gap = GROWTH_RANK[b.growth] - (GROWTH_RANK[growth] ?? 2);
  if (gap > 0) return `Needs ${b.growth} growth — yours is ${growth}, so it may look patchy.`;
  const fit = b.fit[shape];
  if (fit >= 0.9) {
    if (shape === "round") return "Angular lines on the chin elongate and sharpen a round face.";
    if (shape === "square" || shape === "triangle") return "Frames a strong jaw neatly without adding bulk at the corners.";
    if (shape === "oblong" || shape === "rectangle") return "Fuller sides and a short chin keep a long face balanced.";
    if (shape === "heart" || shape === "diamond") return "Adds weight at the chin to balance wider cheekbones.";
    return "Suits your balanced features — keep the lines clean.";
  }
  if (fit >= 0.78) return "A flattering, easy-to-maintain option for you.";
  return "Possible, but other styles flatter your face shape more.";
}

// ─── Per-outfit styling (no new haircut needed) ───────────────────────────────

const OCCASION_VIBE = {
  college: ["casual", "streetwear"], office: ["office", "smart-casual"], interview: ["formal", "office"], date: ["party", "smart-casual"],
  party: ["party", "streetwear"], wedding: ["ethnic", "formal", "party"], festive: ["ethnic", "party"], gym: ["sporty"], travel: ["casual", "sporty"],
  casual: ["casual"], brunch: ["smart-casual", "casual"],
};

/**
 * How to wear the hair and beard you already have with a given outfit: picks a style reachable from the
 * current length by styling or a light trim, matched to the occasion and the outfit's style tags.
 */
export function groomingForOutfit({ gender = "male", grooming = {}, avatar = {}, occasion, styleTags = [], formality = 2.5 }) {
  const hairLength = grooming.hairLength ?? DEFAULT_LENGTHS[gender]?.hairLength ?? 6;
  const beardLength = grooming.beardLength ?? (gender === "female" ? 0 : DEFAULT_LENGTHS.male.beardLength);
  const shape = FACE_SHAPES[grooming.faceShape] ? grooming.faceShape : "oval";
  const hairType = grooming.hairType || "straight";
  const vibes = new Set([...(OCCASION_VIBE[occasion] || []), ...styleTags, formality >= 4 ? "formal" : formality <= 1.5 ? "sporty" : "casual"]);

  const reachable = HAIR_STYLES.filter(
    (h) => (gender === "other" || h.gender === gender) && h.hairTypes.includes(hairType) && (lengthFit(h, hairLength, "hair").status === "now" || (h.r.tie && hairLength >= 22 && h.min <= hairLength)),
  );
  const pool = reachable.length ? reachable : HAIR_STYLES.filter((h) => h.gender === gender || gender === "other").slice(0, 3);
  const hairPick = pool
    .map((h) => {
      const vibeHits = h.vibe.filter((v) => vibes.has(v)).length;
      const current = avatar.hairStyle === h.id ? 0.08 : 0;
      return { h, s: h.fit[shape] * 0.6 + vibeHits * 0.22 + current - (formality >= 4 && h.r.sweep === "messy" ? 0.2 : 0) };
    })
    .sort((a, b) => b.s - a.s)[0]?.h;

  let beard = null;
  if (gender !== "female") {
    const options = BEARD_STYLES.filter((b) => lengthFit(b, beardLength, "beard").status !== "grow" && (b.max >= beardLength * 0.4 || b.id === "none"));
    const best = options
      .map((b) => {
        const vibeHits = b.vibe.filter((v) => vibes.has(v)).length;
        const keep = avatar.beardStyle === b.id ? 0.12 : 0;
        return { b, s: b.fit[shape] * 0.5 + vibeHits * 0.2 + keep };
      })
      .sort((a, z) => z.s - a.s)[0]?.b;
    if (best) {
      const trimTo = best.id === "none" ? 0 : Math.round(lengthFor(best, beardLength));
      beard = {
        id: best.id,
        name: best.name,
        mm: trimTo,
        tip: best.id === "none" ? (beardLength > 0 ? "Shave clean for this one — it suits the occasion." : best.howTo) : `${best.howTo}${trimTo < beardLength - 1 ? ` Trim to about ${trimTo} mm.` : ""}`,
      };
    }
  }

  return {
    hair: hairPick ? { id: hairPick.id, name: hairPick.name, tip: hairPick.howTo, products: hairPick.products, tie: hairPick.r.tie || null } : null,
    beard,
    lengths: { hairLength, beardLength },
  };
}

// ─── Face-shape classifier ────────────────────────────────────────────────────

/**
 * StyleSync's face-shape classifier. Inputs are ratios measured from face landmarks
 * (MediaPipe Face Mesh indices — 10 top, 152 chin, 234/454 cheekbones, 54/284 forehead, 172/397 jaw).
 * Each shape has a prototype; we turn distance-to-prototype into a softmax confidence.
 */
const PROTOTYPES = {
  oval: { length: 1.4, jaw: 0.8, forehead: 0.79, chinAngle: 0.58 },
  round: { length: 1.2, jaw: 0.86, forehead: 0.8, chinAngle: 0.7 },
  square: { length: 1.26, jaw: 0.92, forehead: 0.86, chinAngle: 0.74 },
  rectangle: { length: 1.55, jaw: 0.91, forehead: 0.86, chinAngle: 0.73 },
  oblong: { length: 1.6, jaw: 0.82, forehead: 0.82, chinAngle: 0.6 },
  heart: { length: 1.36, jaw: 0.72, forehead: 0.86, chinAngle: 0.48 },
  diamond: { length: 1.4, jaw: 0.74, forehead: 0.72, chinAngle: 0.5 },
  triangle: { length: 1.3, jaw: 0.95, forehead: 0.72, chinAngle: 0.76 },
};
const SCALE = { length: 0.09, jaw: 0.05, forehead: 0.05, chinAngle: 0.08 };

export function classifyFaceShape(m) {
  if (!m || !m.length) return null;
  const dist = Object.entries(PROTOTYPES).map(([shape, p]) => {
    const d = Object.keys(SCALE).reduce((acc, k) => acc + ((m[k] - p[k]) / SCALE[k]) ** 2, 0);
    return [shape, d];
  });
  const exps = dist.map(([s, d]) => [s, Math.exp(-d / 2)]);
  const total = exps.reduce((a, [, e]) => a + e, 0) || 1;
  const probs = exps.map(([s, e]) => ({ shape: s, p: e / total })).sort((a, b) => b.p - a.p);
  return { shape: probs[0].shape, confidence: Math.round(probs[0].p * 100) / 100, ranking: probs };
}

/** Skin colour + undertone from sampled cheek/forehead pixels ([r,g,b] list). */
export function analyseSkin(samples) {
  if (!samples?.length) return null;
  const labs = samples.map(rgbToLab).filter(([L]) => L > 18 && L < 92);
  if (!labs.length) return null;
  const mid = (arr) => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)];
  const L = mid(labs.map((l) => l[0]));
  const a = mid(labs.map((l) => l[1]));
  const b = mid(labs.map((l) => l[2]));
  const rgbMid = [0, 1, 2].map((c) => mid(samples.map((s) => s[c])));
  // Hue angle in the a*b* plane: higher = more yellow/golden (warm), lower = more red/pink (cool).
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  const undertone = hue > 58 ? "warm" : hue < 46 ? "cool" : "neutral";
  const depth = L > 70 ? "fair" : L > 58 ? "light" : L > 46 ? "medium" : L > 34 ? "tan" : "deep";
  return { skinHex: rgbToHex(rgbMid), undertone, depth, hueAngle: Math.round(hue), lightness: Math.round(L) };
}

/** Colours that flatter a skin undertone (names from the shared PALETTE). */
export const UNDERTONE_PALETTES = {
  warm: {
    label: "Warm undertone",
    best: ["mustard", "olive", "rust", "camel", "cream", "coral", "peach", "emerald", "brown", "khaki", "gold", "teal"],
    avoid: ["magenta", "lavender", "silver", "sky blue"],
    metals: "Gold and rose-gold watches and jewellery glow on you.",
    tip: "Earthy, sun-baked shades (mustard, olive, rust) make warm skin look radiant.",
  },
  cool: {
    label: "Cool undertone",
    best: ["navy", "royal blue", "emerald", "burgundy", "lavender", "magenta", "charcoal", "white", "sky blue", "plum", "wine", "gray"],
    avoid: ["mustard", "orange", "camel", "khaki"],
    metals: "Silver, steel and white gold watches suit you best.",
    tip: "Jewel tones (navy, emerald, burgundy) and crisp white bring out cool skin.",
  },
  neutral: {
    label: "Neutral undertone",
    best: ["teal", "blush", "navy", "off-white", "sage", "burgundy", "denim", "charcoal", "coral", "emerald", "beige", "white"],
    avoid: ["orange", "yellow"],
    metals: "Lucky you — both silver and gold work. Mix metals with confidence.",
    tip: "You can wear most colours; muted mid-tones (teal, sage, blush) look especially polished.",
  },
};
