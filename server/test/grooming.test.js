import test from "node:test";
import assert from "node:assert/strict";
import { analyseSkin, classifyFaceShape, recommendGrooming } from "../../shared/grooming.js";
import { matches, applyUpdate } from "../src/db/query.js";

test("face-shape classifier recognises its prototypes", () => {
  assert.equal(classifyFaceShape({ length: 1.2, jaw: 0.86, forehead: 0.8, chinAngle: 0.7 }).shape, "round");
  assert.equal(classifyFaceShape({ length: 1.6, jaw: 0.84, forehead: 0.83, chinAngle: 0.62 }).shape, "oblong");
  assert.equal(classifyFaceShape({ length: 1.36, jaw: 0.7, forehead: 0.87, chinAngle: 0.47 }).shape, "heart");
});

test("round faces get height on top and angular beards", () => {
  const rec = recommendGrooming({ faceShape: "round", gender: "male", beardGrowth: "full" });
  assert.ok(["quiff", "pompadour"].includes(rec.hair[0].id));
  assert.ok(["short-boxed", "goatee", "van-dyke", "anchor", "balbo"].includes(rec.beards[0].id));
});

test("patchy growth avoids full beards", () => {
  const rec = recommendGrooming({ faceShape: "heart", gender: "male", beardGrowth: "patchy" });
  assert.notEqual(rec.beards[0].id, "full");
});

test("women get no beard suggestions", () => {
  assert.equal(recommendGrooming({ faceShape: "oval", gender: "female" }).beards.length, 0);
});

test("skin undertone detection", () => {
  assert.equal(analyseSkin([[224, 172, 105], [220, 170, 110]]).undertone, "warm");
  assert.equal(analyseSkin([[230, 180, 190], [225, 175, 185]]).undertone, "cool");
});

test("file-store query engine supports Mongo operators", () => {
  const doc = { a: 1, tags: ["x", "y"], nested: { n: 5 } };
  assert.ok(matches(doc, { tags: "x", "nested.n": { $gte: 5 } }));
  assert.ok(matches(doc, { $or: [{ a: 2 }, { a: { $in: [1, 3] } }] }));
  assert.ok(!matches(doc, { a: { $ne: 1 } }));
  const updated = applyUpdate(structuredClone(doc), { $inc: { a: 2 }, $push: { tags: "z" }, $set: { "nested.m": 1 } });
  assert.equal(updated.a, 3);
  assert.deepEqual(updated.tags, ["x", "y", "z"]);
  assert.equal(updated.nested.m, 1);
});
