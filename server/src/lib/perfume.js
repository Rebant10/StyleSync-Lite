import { perfumeById, PERFUMES } from "../../../shared/perfumes.js";
import { blankPerfume, completePerfume, parseNotes } from "../../../shared/scent.js";
import { OCCASION_IDS, PERFUME_FAMILIES, PERFUME_INTENSITY, SEASONS } from "../../../shared/taxonomy.js";

const FAMILY_IDS = PERFUME_FAMILIES.map((f) => f.id);
const TIMES = ["day", "night", "any"];
const oneOf = (v, list) => (list.includes(v) ? v : undefined);
const text = (v, max) => String(v || "").trim().slice(0, max);
const noteList = (v) => parseNotes(v).map((n) => n.slice(0, 40)).filter(Boolean).slice(0, 12);
const pickList = (v, allowed) => (Array.isArray(v) ? [...new Set(v.map((x) => String(x).toLowerCase().trim()).filter((x) => allowed.includes(x)))] : []);

const fromCatalogue = (entry) => ({
  catalogId: entry.id,
  brand: entry.brand,
  label: entry.name,
  top: entry.top,
  heart: entry.heart,
  base: entry.base,
  family: entry.family,
  intensity: entry.intensity,
  timeOfDay: entry.time,
  set: { family: true, intensity: true, time: true, bestFor: false },
});

/** A perfume from an edit form or API call, validated, with whatever wasn't chosen worked out from the notes. */
export function cleanPerfume(raw = {}, sub) {
  const known = raw.catalogId ? perfumeById(String(raw.catalogId)) : null;
  const ownBestFor = Boolean(raw.set?.bestFor && raw.bestFor);
  const bestFor = ownBestFor
    ? { seasons: pickList(raw.bestFor.seasons, SEASONS), occasions: pickList(raw.bestFor.occasions, OCCASION_IDS), time: oneOf(raw.bestFor.time, TIMES) || "any" }
    : undefined;
  if (known) {
    const entry = fromCatalogue(known);
    return completePerfume({ ...entry, set: { ...entry.set, bestFor: ownBestFor }, ...(bestFor && { bestFor }) }, known.type);
  }
  const family = oneOf(raw.family, FAMILY_IDS);
  const intensity = oneOf(raw.intensity, PERFUME_INTENSITY);
  const timeOfDay = oneOf(raw.timeOfDay, TIMES);
  // Older app versions send family / strength / time from dropdowns and no `set`.
  const set = raw.set
    ? { family: Boolean(raw.set.family && family), intensity: Boolean(raw.set.intensity && intensity), time: false, bestFor: ownBestFor }
    : { family: Boolean(family), intensity: Boolean(intensity), time: Boolean(timeOfDay), bestFor: false };
  return completePerfume(
    {
      ...(raw.brand && { brand: text(raw.brand, 40) }),
      ...(raw.label && { label: text(raw.label, 60) }),
      top: noteList(raw.top),
      heart: noteList(raw.heart),
      base: noteList(raw.base),
      notes: text(raw.notes, 240),
      ...(family && { family }),
      ...(intensity && { intensity }),
      ...(timeOfDay && { timeOfDay }),
      ...(bestFor && { bestFor }),
      set,
    },
    sub,
  );
}

const squash = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "");

/** The catalogue entry a bottle's label names, if any ("Dior" + "Sauvage" → Dior Sauvage EDT). */
export function matchCatalogue(brand, name) {
  const b = squash(brand);
  const n = squash(name);
  if (!n) return null;
  const hits = PERFUMES.filter((p) => (!b || squash(p.brand).includes(b) || b.includes(squash(p.brand))) && (squash(p.name) === n || squash(p.name).startsWith(n) || n.startsWith(squash(p.name))));
  return hits.sort((x, y) => Math.abs(squash(x.name).length - n.length) - Math.abs(squash(y.name).length - n.length))[0] || null;
}

/** A perfume from photo detection: the catalogue entry when the label matches one, else the detected notes. */
export function perfumeFromDetection(detected = {}, sub) {
  const known = matchCatalogue(detected.brand, detected.name);
  if (known) return completePerfume(fromCatalogue(known), known.type);
  const hasNotes = [detected.top, detected.heart, detected.base].some((t) => noteList(t).length);
  return cleanPerfume(
    {
      brand: detected.brand,
      label: detected.name,
      top: detected.top,
      heart: detected.heart,
      base: detected.base,
      notes: detected.notes,
      family: detected.family,
      intensity: detected.intensity,
      set: { family: !hasNotes, intensity: Boolean(detected.intensity), bestFor: false },
    },
    sub,
  );
}

export { blankPerfume };
