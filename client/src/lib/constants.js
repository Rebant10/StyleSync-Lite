import {
  CalendarDays, ChartPie, Home, Scissors, Shirt, Shapes, Sparkles, Bookmark, UserRound, Wand2,
} from "lucide-react";

export const NAV = [
  { to: "/dashboard", label: "Home", icon: Home, mobile: true },
  { to: "/wardrobe", label: "Wardrobe", icon: Shirt, mobile: true },
  { to: "/stylist", label: "AI Stylist", icon: Sparkles, mobile: true },
  { to: "/try-on", label: "Try-On", icon: Wand2, mobile: true },
  { to: "/grooming", label: "Hair & Beard", icon: Scissors },
  { to: "/planner", label: "Planner", icon: CalendarDays },
  { to: "/looks", label: "Saved looks", icon: Bookmark },
  { to: "/insights", label: "Insights", icon: ChartPie },
  { to: "/profile", label: "My Model & profile", icon: UserRound },
];

export const SLOT_ORDER = ["top", "bottom", "onepiece", "outerwear", "footwear", "watch", "perfume"];

export const SLOT_LABEL = {
  top: "Top",
  bottom: "Bottom",
  onepiece: "One-piece",
  outerwear: "Layer",
  footwear: "Shoes",
  watch: "Watch",
  perfume: "Perfume",
  accessory: "Accessory",
};

export const BREAKDOWN_LABEL = {
  color: "Colour harmony",
  occasion: "Occasion fit",
  weather: "Weather fit",
  formality: "Formality balance",
  style: "Style match",
  fresh: "Freshness",
  taste: "Your taste",
};

export const CategoryIcon = Shapes;

/** Flatten a recommend/evaluate/saved-look `items` object into a list of [role, item]. */
export function piecesList(items = {}) {
  const out = [];
  for (const role of SLOT_ORDER) if (items[role]) out.push([role, items[role]]);
  for (const a of items.accessories || []) if (a) out.push(["accessory", a]);
  return out;
}

/** Build the `{role: id, accessories: [ids]}` payload the API expects from hydrated items. */
export function refsOf(items = {}) {
  const refs = {};
  for (const role of SLOT_ORDER) if (items[role]?._id) refs[role] = items[role]._id;
  refs.accessories = (items.accessories || []).map((a) => a?._id).filter(Boolean);
  return refs;
}

export const matchTone = (m) => (m >= 80 ? "text-success" : m >= 62 ? "text-brand-cyan" : m >= 45 ? "text-warning" : "text-destructive");
