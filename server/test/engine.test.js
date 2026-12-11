import test from "node:test";
import assert from "node:assert/strict";
import { seedItemsFor } from "../src/catalog/seeds.js";
import { recommend, evaluateOutfit } from "../src/engine/recommend.js";
import { emptyTaste, predict, trainStep } from "../src/engine/taste.js";
import { pairHarmony } from "../src/engine/harmony.js";
import { seasonsFor } from "../../shared/taxonomy.js";

const withIds = (items) => items.map((it, i) => ({ ...it, _id: `item${i}` }));
const male = withIds(seedItemsFor("male"));
const female = withIds(seedItemsFor("female"));
const weather = (temp, condition = "Clear") => ({ city: "Lucknow", temp, feelsLike: temp, condition, isDay: true });

const subs = (outfit) => Object.values(outfit.items).flat().filter(Boolean).map((i) => i.category.sub);

test("interview at 24°C picks formal shirt, trousers and formal shoes", () => {
  const { outfits } = recommend({ items: male, weather: weather(24), occasion: "interview", time: "day", gender: "male" });
  const best = subs(outfits[0]);
  assert.ok(best.includes("formal shirt"), best.join());
  assert.ok(best.includes("trousers"), best.join());
  assert.ok(best.includes("formal shoes"), best.join());
});

test("festive look for women is ethnic", () => {
  const { outfits } = recommend({ items: female, weather: weather(27, "Clouds"), occasion: "festive", time: "evening", gender: "female" });
  const best = outfits[0].items;
  assert.ok(best.onepiece?.style.includes("ethnic"), JSON.stringify(subs(outfits[0])));
});

test("wedding look for men includes the kurta", () => {
  const { outfits } = recommend({ items: male, weather: weather(22), occasion: "wedding", time: "evening", gender: "male" });
  assert.equal(outfits[0].items.top?.category.sub, "kurta");
});

test("heatwave avoids hoodies and sweaters", () => {
  const { outfits } = recommend({ items: male, weather: weather(39), occasion: "college", time: "day", gender: "male" });
  for (const o of outfits) assert.ok(!["hoodie", "sweater"].includes(o.items.top?.category.sub), subs(o).join());
});

test("cold weather adds a layer", () => {
  const { outfits } = recommend({ items: male, weather: weather(6), occasion: "casual", time: "day", gender: "male" });
  const layered = outfits[0].items.outerwear || ["hoodie", "sweater"].includes(outfits[0].items.top?.category.sub);
  assert.ok(layered, subs(outfits[0]).join());
});

test("gym never gets formal shoes", () => {
  const { outfits } = recommend({ items: male, weather: weather(26), occasion: "sports", time: "day", gender: "male" });
  for (const o of outfits) assert.notEqual(o.items.footwear?.category.sub, "formal shoes");
});

test("every look gets a watch and a perfume from the wardrobe", () => {
  const { outfits } = recommend({ items: female, weather: weather(30), occasion: "date", time: "evening", gender: "female" });
  for (const o of outfits) {
    assert.ok(o.items.watch, "watch");
    assert.ok(o.items.perfume, "perfume");
  }
});

test("recommendations are diverse and sorted by match", () => {
  const { outfits } = recommend({ items: male, weather: weather(25), occasion: "college", time: "day", gender: "male" });
  assert.equal(outfits.length, 4);
  assert.equal(new Set(outfits.map((o) => o.key)).size, 4);
  for (let i = 1; i < outfits.length; i++) assert.ok(outfits[i - 1].match >= outfits[i].match);
});

test("taste model learns from likes and dislikes", () => {
  const items = male;
  const { outfits } = recommend({ items, weather: weather(25), occasion: "college", time: "day", gender: "male" });
  const v = outfits[0].vector;
  let taste = emptyTaste();
  const before = predict(taste, v);
  for (let i = 0; i < 5; i++) taste = trainStep(taste, v, "like").taste;
  assert.ok(predict(taste, v) > before, "likes should raise the score");
  let t2 = emptyTaste();
  for (let i = 0; i < 5; i++) t2 = trainStep(t2, v, "dislike").taste;
  assert.ok(predict(t2, v) < before, "dislikes should lower the score");
  assert.equal(t2.samples, 5);
});

test("evaluateOutfit scores a hand-built look", () => {
  const find = (sub) => male.find((i) => i.category.sub === sub);
  const out = evaluateOutfit({
    pieces: { top: find("t-shirt"), bottom: find("jeans"), footwear: find("sneakers") },
    weather: weather(25),
    occasion: "college",
    time: "day",
    gender: "male",
    wardrobe: male,
  });
  assert.ok(out.match > 60);
  assert.ok(out.suggestions.watch);
});

test("undertone nudges face-framing colours and explains why", () => {
  const find = (sub) => male.find((i) => i.category.sub === sub);
  const pieces = { top: { ...find("t-shirt"), color: ["mustard"] }, bottom: find("jeans"), footwear: find("sneakers") };
  const args = { pieces, weather: weather(25), occasion: "college", time: "day", gender: "male", wardrobe: male };
  const warm = evaluateOutfit({ ...args, undertone: "warm" });
  const cool = evaluateOutfit({ ...args, undertone: "cool" });
  assert.ok(warm.match > cool.match, `${warm.match} vs ${cool.match}`);
  assert.ok(warm.reasons.some((r) => /flatters your warm undertone/.test(r)), warm.reasons.join(" | "));
  assert.ok(cool.reasons.some((r) => /wash out a cool undertone/.test(r)), cool.reasons.join(" | "));
});

test("colour harmony basics", () => {
  assert.ok(pairHarmony("navy", "white") > pairHarmony("red", "green"));
  assert.ok(pairHarmony("black", "beige") >= 0.9);
});

test("seasons come from warmth and rain, not warmth alone", () => {
  const of = (sub, name, color) => seasonsFor({ category: { sub }, name, color: [color] }).seasons;
  assert.deepEqual(of("t-shirt", "Teal t-shirt", "teal"), ["summer", "monsoon", "autumn", "spring"]);
  assert.ok(!of("jeans", "Blue jeans", "denim").includes("monsoon"));
  assert.ok(!of("jeans", "Blue jeans", "denim").includes("summer"));
  assert.ok(!of("chinos", "Beige chinos", "beige").includes("monsoon"));
  assert.ok(of("chinos", "Navy chinos", "navy").includes("monsoon"));
  assert.ok(!of("sneakers", "Burgundy canvas sneakers", "burgundy").includes("monsoon"));
  assert.ok(of("boots", "Brown boots", "brown").includes("monsoon"));
  assert.deepEqual(of("hoodie", "Gray hoodie", "gray"), ["autumn", "winter"]);
  assert.ok(of("raincoat", "Yellow raincoat", "yellow").includes("monsoon"));
});
