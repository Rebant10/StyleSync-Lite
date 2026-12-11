import test from "node:test";
import assert from "node:assert/strict";
import { PERFUMES } from "../../shared/perfumes.js";
import { completePerfume, inferBestFor, scentProfile } from "../../shared/scent.js";
import { cleanPerfume, matchCatalogue, perfumeFromDetection } from "../src/lib/perfume.js";
import { pickPerfume } from "../src/engine/accessories.js";

const guess = (pyramid, sub = "eau de parfum") => inferBestFor(scentProfile({ ...pyramid, sub, familySet: false, intensitySet: false }));

test("fresh pyramids read as summer daytime scents", () => {
  const bf = guess({ top: ["bergamot", "lemon", "sea salt"], heart: ["marine notes", "lavender"], base: ["white musk"] }, "eau de toilette");
  assert.equal(bf.time, "day");
  assert.ok(bf.seasons.includes("summer"));
  assert.ok(!bf.seasons.includes("winter"));
  assert.ok(bf.occasions.some((o) => ["office", "casual", "college", "travel"].includes(o)));
});

test("sweet, resinous pyramids read as winter evening scents", () => {
  const bf = guess({ top: ["saffron"], heart: ["rose", "oud"], base: ["amber", "vanilla", "benzoin"] });
  assert.equal(bf.time, "night");
  assert.ok(bf.seasons.includes("winter"));
  assert.ok(!bf.seasons.includes("summer"));
  assert.ok(bf.occasions.some((o) => ["date", "party", "wedding", "festive"].includes(o)));
});

test("best for is worked out from the notes unless the user chose it", () => {
  const auto = cleanPerfume({ top: ["grapefruit"], heart: ["mint"], base: ["vetiver"], set: {} }, "eau de toilette");
  assert.equal(auto.set.bestFor, false);
  assert.deepEqual(auto.bestFor.seasons, auto.bestFor.seasons.filter((s) => s !== "winter"));

  const own = cleanPerfume(
    { top: ["grapefruit"], heart: ["mint"], base: ["vetiver"], set: { bestFor: true }, bestFor: { seasons: ["winter", "nope"], occasions: ["wedding", "bogus"], time: "night" } },
    "eau de toilette",
  );
  assert.deepEqual(own.bestFor, { seasons: ["winter"], occasions: ["wedding"], time: "night" });
  assert.equal(own.timeOfDay, "night");
});

test("perfumes saved before the pyramid keep working", () => {
  const legacy = cleanPerfume({ family: "aquatic", intensity: "light", timeOfDay: "day", notes: "sea salt, citrus, musk" }, "eau de toilette");
  assert.equal(legacy.family, "aquatic");
  assert.equal(legacy.intensity, "light");
  assert.equal(legacy.bestFor.time, "day");
  assert.ok(legacy.bestFor.seasons.length >= 2);
});

test("the catalogue is complete and labels match it", () => {
  const ids = new Set(PERFUMES.map((p) => p.id));
  assert.equal(ids.size, PERFUMES.length);
  assert.ok(PERFUMES.length >= 150);
  // Attars and single-molecule scents are linear, so not every entry has all three tiers.
  for (const p of PERFUMES) assert.ok(p.top.length + p.heart.length + p.base.length > 0, `${p.id} has no notes`);
  assert.ok(PERFUMES.filter((p) => p.top.length && p.heart.length && p.base.length).length > PERFUMES.length * 0.9);
  assert.match(matchCatalogue("Dior", "Sauvage").id, /sauvage/);
  const detected = perfumeFromDetection({ brand: "Chanel", name: "Bleu de Chanel EDP" }, "eau de parfum");
  assert.equal(detected.catalogId, "chanel-bleu-de-chanel-edp");
  assert.ok(detected.heart.includes("jasmine"));
});

test("the engine picks the fresh scent for a casual day and the warm one for a date", () => {
  const item = (id, perfume, sub) => ({ _id: id, category: { main: "perfume", sub }, perfume: completePerfume(perfume, sub) });
  const fresh = item("fresh", { top: ["neroli", "bergamot"], heart: ["petitgrain"], base: ["white musk"], set: {} }, "cologne");
  const warm = item("warm", { top: ["saffron"], heart: ["rose", "oud"], base: ["amber", "vanilla"], set: {} }, "eau de parfum");
  const ctx = { temp: 14, season: "winter", occasionNoun: "the day" };
  assert.equal(pickPerfume([fresh, warm], { ...ctx, occasion: "casual", evening: false }).item._id, "fresh");
  assert.equal(pickPerfume([fresh, warm], { ...ctx, occasion: "date", evening: true }).item._id, "warm");
});
