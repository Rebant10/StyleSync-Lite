// Fashion colour palette shared by the recommendation engine (server) and the avatar renderer (client).

export const PALETTE = {
  black: "#16161a",
  charcoal: "#36454f",
  gray: "#8a8d93",
  "light gray": "#c9cbd0",
  white: "#f7f7f5",
  "off-white": "#efeadf",
  cream: "#f1e6c8",
  ivory: "#f4efdc",
  beige: "#d9c7a3",
  khaki: "#bfae7c",
  tan: "#c49a6c",
  camel: "#b6884d",
  brown: "#6f4a2e",
  chocolate: "#4a2f20",
  navy: "#1f2a48",
  denim: "#3d5a80",
  "light denim": "#7d9cc0",
  blue: "#2f5fd0",
  "royal blue": "#2440b3",
  "sky blue": "#86bbe6",
  teal: "#127475",
  "dusty teal": "#5f8786",
  turquoise: "#33b7b0",
  mint: "#a8e0c5",
  sage: "#9cae8c",
  green: "#2f8f4e",
  emerald: "#1f7a5a",
  "forest green": "#22442f",
  olive: "#6b6b2f",
  yellow: "#f2c94c",
  mustard: "#c99a2e",
  gold: "#c8a24a",
  orange: "#e57a2e",
  rust: "#a4492a",
  peach: "#f4b69a",
  coral: "#ee6f5f",
  red: "#c8312f",
  maroon: "#6b1d2a",
  burgundy: "#7a1f3d",
  wine: "#5a1630",
  pink: "#e88aa8",
  blush: "#f2c4c8",
  magenta: "#b4246f",
  purple: "#6b3fa0",
  lavender: "#b9a6dd",
  lilac: "#c8a2c8",
  plum: "#5d2e57",
  silver: "#c0c4cc",
  "rose gold": "#c9917a",
  gunmetal: "#4a4f57",
  multicolor: "#9b7bd4",
};

export const NEUTRALS = new Set([
  "black", "charcoal", "gray", "light gray", "white", "off-white", "cream", "ivory",
  "beige", "khaki", "tan", "camel", "brown", "chocolate", "navy", "denim", "light denim",
  "silver", "gunmetal", "olive",
]);

const ALIASES = {
  grey: "gray",
  "dark gray": "charcoal",
  "dark grey": "charcoal",
  "light grey": "light gray",
  offwhite: "off-white",
  "off white": "off-white",
  "navy blue": "navy",
  "dark blue": "navy",
  "light blue": "sky blue",
  "baby blue": "sky blue",
  indigo: "denim",
  "dark green": "forest green",
  "bottle green": "forest green",
  "olive green": "olive",
  "army green": "olive",
  "dark brown": "chocolate",
  "light brown": "tan",
  nude: "beige",
  sand: "beige",
  stone: "beige",
  violet: "purple",
  "hot pink": "magenta",
  fuchsia: "magenta",
  "rose": "blush",
  "dusty pink": "blush",
  "baby pink": "blush",
  "sea green": "teal",
  "muted teal": "dusty teal",
  "slate teal": "dusty teal",
  aqua: "turquoise",
  cyan: "turquoise",
  lime: "green",
  saffron: "orange",
  ochre: "mustard",
  "mustard yellow": "mustard",
  terracotta: "rust",
  brick: "rust",
  golden: "gold",
  steel: "silver",
  "stainless steel": "silver",
  multi: "multicolor",
  "multi-color": "multicolor",
  printed: "multicolor",
  unknown: "gray",
};

export function normalizeColorName(name) {
  const raw = String(name || "").trim().toLowerCase();
  if (!raw) return "gray";
  if (PALETTE[raw]) return raw;
  if (ALIASES[raw]) return ALIASES[raw];
  const words = raw.split(/[\s/-]+/).reverse();
  for (const w of words) {
    if (PALETTE[w]) return w;
    if (ALIASES[w]) return ALIASES[w];
  }
  return raw;
}

export function colorHex(name) {
  if (typeof name === "string" && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(name.trim())) return name.trim().toLowerCase();
  const n = normalizeColorName(name);
  return PALETTE[n] || PALETTE.gray;
}

export function hexToRgb(hex) {
  const h = String(hex).replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex([r, g, b]) {
  return "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
}

export function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

export function rgbToLab([r, g, b]) {
  const inv = (c) => {
    c /= 255;
    return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92;
  };
  const R = inv(r), G = inv(g), B = inv(b);
  const X = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047;
  const Y = R * 0.2126729 + G * 0.7151522 + B * 0.072175;
  const Z = (R * 0.0193339 + G * 0.119192 + B * 0.9503041) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function deltaE(lab1, lab2) {
  return Math.hypot(lab1[0] - lab2[0], lab1[1] - lab2[1], lab1[2] - lab2[2]);
}

const PALETTE_LAB = Object.entries(PALETTE)
  .filter(([name]) => name !== "multicolor")
  .map(([name, hex]) => [name, rgbToLab(hexToRgb(hex))]);

export function nearestColorName(rgb, exclude) {
  const lab = rgbToLab(rgb);
  let best = "gray";
  let bestD = Infinity;
  for (const [name, pl] of PALETTE_LAB) {
    if (exclude?.includes(name)) continue;
    const d = deltaE(lab, pl);
    if (d < bestD) {
      bestD = d;
      best = name;
    }
  }
  return best;
}

export function isNeutral(name) {
  return NEUTRALS.has(normalizeColorName(name));
}

export function colorInfo(name) {
  const n = normalizeColorName(name);
  const hex = colorHex(n);
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  return { name: n, hex, hue: h, sat: s, light: l, neutral: isNeutral(n) };
}

/** Shade a hex colour: amount -1..1 (negative darkens, positive lightens). */
export function shade(hex, amount) {
  const [r, g, b] = hexToRgb(hex);
  const t = amount < 0 ? 0 : 255;
  const p = Math.abs(amount);
  return rgbToHex([r + (t - r) * p, g + (t - g) * p, b + (t - b) * p]);
}

export function isDark(hex) {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}
