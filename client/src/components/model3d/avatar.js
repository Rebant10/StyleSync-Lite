import * as THREE from "three";
import { isDark, shade } from "@shared/colors.js";
import { assetUrl } from "@/lib/api";
import { armGeometry, earGeometry, footGeometry, footPose, handGeometry, headGeometry, headTint, legGeometry, makeBody, neckGeometry, thumbGeometry, torsoGeometry } from "./body";
import { buildBrows, buildEyes, irisTexture } from "./face";
import { buildBeard, buildHair } from "./hair";
import { buildBottom, buildOnePiece, buildOuter, buildTop, garmentSpec } from "./garments";
import { buildShoes, shoeInfo, shoePose } from "./footwear";
import { buildAccessory, buildWatch } from "./extras";
import { smooth, tubeGeometry } from "./geometry";
import { beardMaterial, fabricMaterial, FABRIC_OF, glass, hairMaterial, leatherMaterial, metal, photoMaterial, skinMaterial, solid, soleMaterial, textureMaterial } from "./materials";
import { photoMean, photoPatch, photoReady, photoTexture, preparePhoto, projectPhoto } from "./photo";
import { dialMap, loadSwatch } from "./textures";

export const DEFAULT_HAIR = { male: "textured-crop", female: "long-waves", other: "curtains" };
const DEFAULT_SKIN = { male: "#b97a56", female: "#c68a5f", other: "#b97a56" };
const TUCK_TOPS = new Set(["shirt", "formal shirt", "blouse", "linen shirt"]);
const TUCK_BOTTOMS = new Set(["trousers", "chinos", "skirt", "midi skirt", "wide-leg pants"]);

function lru(max) {
  const m = new Map();
  return {
    get(k) {
      if (!m.has(k)) return undefined;
      const v = m.get(k);
      m.delete(k);
      m.set(k, v);
      return v;
    },
    set(k, v) {
      m.set(k, v);
      if (m.size > max) m.delete(m.keys().next().value);
      return v;
    },
  };
}

const hashStr = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % 997 + 1;
};

/** Everything about the person (not the clothes) that changes how the model looks. */
export function lookOf(profile = {}, opts = {}) {
  const gender = profile?.gender === "female" ? "female" : profile?.gender === "other" ? "other" : "male";
  const av = profile?.avatar || {};
  const gr = profile?.grooming || {};
  return {
    gender,
    female: gender === "female",
    build: av.build || profile?.bodyType || "regular",
    height: av.height || "average",
    heightCm: Number(av.heightCm) || null,
    weightKg: Number(av.weightKg) || null,
    faceShape: gr.faceShape || av.faceShape || "oval",
    skin: av.skinTone || DEFAULT_SKIN[gender],
    hairColor: av.hairColor || "#1e1410",
    eyeColor: av.eyeColor || "#3b2416",
    hairStyle: opts.hairStyle || av.hairStyle || DEFAULT_HAIR[gender],
    hairLength: opts.hairLength ?? null,
    hairFade: opts.hairFade ?? av.hairFade ?? null,
    hairType: gr.hairType || "straight",
    beardStyle: gender === "female" ? "none" : opts.beardStyle || av.beardStyle || "none",
    beardLength: opts.beardLength ?? null,
    beardFade: opts.beardFade ?? av.beardFade ?? null,
  };
}

const bodies = lru(12);
function bodyFor(look) {
  const key = [look.gender, look.build, look.height, look.heightCm, look.weightKg, look.faceShape].join("|");
  const avatar = { build: look.build, height: look.height, heightCm: look.heightCm, weightKg: look.weightKg };
  return bodies.get(key) || bodies.set(key, Object.assign(makeBody({ gender: look.gender, avatar, grooming: { faceShape: look.faceShape } }), { key }));
}

// ─── Materials ────────────────────────────────────────────────────────────────

const mats = new Map();
const memo = (key, make) => (mats.has(key) ? mats.get(key) : (mats.set(key, make()), mats.get(key)));
const pseudoSpec = (color, fabric) => ({ key: `x:${fabric}:${color}`, color, accent: color, pattern: "solid", fabric, seed: 1 });

function extraMaterial(m) {
  switch (m.kind) {
    case "metal": return metal(m.color, m.links ? 0.34 : 0.24);
    case "leather": return leatherMaterial(m.color, 0.35);
    case "knit": return fabricMaterial(pseudoSpec(m.color, "knit"));
    case "silk": return fabricMaterial(pseudoSpec(m.color, "silk"));
    case "fabric": return fabricMaterial(pseudoSpec(m.color, "twill"));
    case "rubber": return solid(m.color, { roughness: 0.62, clearcoat: 0.25 });
    case "glass": return glass(m.color);
    case "plastic": return solid(m.color, { roughness: 0.22, clearcoat: 0.9 });
    case "matte": return solid(m.color, { roughness: 0.42, metalness: 0.75 });
    case "dial": {
      const photo = m.photo && photoTexture(m.photo, "dial", { channel: 0 });
      if (photo) return memo(`dial:photo:${m.photo}`, () => textureMaterial(photo, { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }));
      return memo(`dial:${m.sub}:${m.dial}:${m.metal}`, () => textureMaterial(dialMap(m.sub, m.dial, m.metal), { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 }));
    }
    default: return solid(m.color || "#888888");
  }
}

const plainBack = (spec) => spec.photoMode === "torso" && (spec.pattern === "solid" || spec.pattern === "graphic");
const photoOf = (spec, part, opts) => {
  if (!part?.photoSide || !spec.photoUrl) return null;
  if (part.photoSide === "back" && plainBack(spec)) return null;
  const map = photoTexture(spec.photoUrl, spec.photoMode, { flatten: spec.photoFlat });
  return map ? photoMaterial(spec, map, opts) : null;
};

function garmentMaterial(role, spec, part) {
  if (role && typeof role === "object") return extraMaterial(role);
  const photo = photoOf(spec, part);
  if (photo) return photo;
  if (part?.photoSide === "back") return fabricMaterial({ ...spec, pattern: "solid", key: `${spec.key}:plain` });
  const c = spec.color;
  switch (role) {
    case "main":
      return spec.pattern === "graphic" && !part.decal ? fabricMaterial({ ...spec, pattern: "solid", key: `${spec.key}:plain` }) : fabricMaterial(spec, "main");
    case "accent":
    case "trim":
    case "lining":
      return fabricMaterial(spec, role);
    case "cuff":
      return fabricMaterial(spec, "main");
    case "button":
      return solid(spec.sub === "kurta" || spec.sub === "sherwani" || spec.sub === "nehru jacket" ? "#d9c27a" : isDark(c) ? shade(c, 0.12) : shade(c, -0.12), { roughness: 0.3, clearcoat: 0.8, metalness: spec.sub === "sherwani" ? 0.6 : 0 });
    case "metal":
      return metal(spec.sub === "jeans" || spec.sub === "denim jacket" ? "#b38b52" : "#c9ccd2", 0.35);
    case "zip":
      return metal(isDark(c) ? "#9b9ea4" : "#c5c8ce", 0.4);
    case "thread":
      return solid(spec.pattern === "denim" ? "#c88b3c" : shade(c, isDark(c) ? 0.3 : -0.3), { roughness: 0.9 });
    case "string":
      return solid(isDark(c) ? "#ecebe6" : shade(c, -0.35), { roughness: 0.8 });
    case "gold":
      return metal("#caa24c", 0.38);
    case "cream":
      return fabricMaterial({ ...spec, color: "#efe8da", accent: "#efe8da", pattern: "solid", fabric: "woven", key: `${spec.key}:cream` });
    default:
      return fabricMaterial(spec, "main");
  }
}

function shoeMaterial(role, spec, part) {
  if (role && typeof role === "object") return extraMaterial(role);
  const c = spec.color;
  const info = shoeInfo(spec.sub);
  // The photo already has its own highlights, so only a little extra polish on top.
  const photo = photoOf(spec, part, { gloss: role === "main" ? (info.gloss || 0) * 0.35 : 0 });
  if (photo) return photo;
  const sporty = spec.sub === "sneakers" || spec.sub === "sports shoes";
  switch (role) {
    case "main": return info.gloss ? leatherMaterial(c, info.gloss) : fabricMaterial({ ...spec, pattern: spec.pattern === "denim" ? "solid" : spec.pattern }, "main");
    case "accent": return fabricMaterial(spec, "accent");
    case "sole": return soleMaterial(sporty ? (spec.sub === "sports shoes" && isDark(c) ? "#2c2d33" : "#f1f0ea") : spec.sub === "boots" ? "#2b2522" : shade(c, -0.35));
    case "heel": return leatherMaterial(spec.sub === "heels" ? shade(c, -0.12) : "#1d1916", 0.55);
    case "lace": return solid(isDark(c) ? shade(c, 0.12) : "#f3f2ee", { roughness: 0.85 });
    case "sock": return fabricMaterial(pseudoSpec(isDark(c) ? "#2b2c31" : "#ecebe6", "rib"));
    case "lining": return fabricMaterial(pseudoSpec("#34353b", "rib"));
    case "thread": return solid(shade(c, -0.3), { roughness: 0.9 });
    default: return fabricMaterial(spec, "main");
  }
}

const irisMaterial = (hex) => memo(`iris:${hex}`, () => textureMaterial(irisTexture(hex), { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 }));

// ─── Person: skin, face, hair, beard ──────────────────────────────────────────

const lin = (hex) => new THREE.Color(hex).toArray();
const mixHex = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

const people = lru(10);
function personParts(body, look, clothes) {
  const key = [body.key, look.skin, look.hairColor, look.eyeColor, look.hairStyle, look.hairLength, look.hairFade, look.hairType, look.beardStyle, look.beardLength, look.beardFade, clothes, look.capped].join("|");
  const hit = people.get(key);
  if (hit) return hit;
  const skinM = skinMaterial(look.skin);
  const parts = [];
  const add = (geo, mat) => geo && geo.attributes?.position?.count && parts.push({ geo, mat });
  add(torsoGeometry(body), skinM);
  add(neckGeometry(body), skinM);
  for (const side of [1, -1]) {
    add(armGeometry(body, side), skinM);
    add(legGeometry(body, side), skinM);
    add(handGeometry(body, side), skinM);
    const th = thumbGeometry(body, side);
    add(tubeGeometry(th.path, th.r, { radial: 10 }), skinM);
    add(earGeometry(body, side), skinM);
  }

  const hair = buildHair(body, { style: look.hairStyle, length: look.hairLength ?? undefined, hairType: look.hairType, clothes, capped: look.capped, fade: look.hairFade });
  const beard = look.female ? null : buildBeard(body, { style: look.beardStyle, mm: look.beardLength ?? undefined, fade: look.beardFade });
  const lip = look.female ? shade("#b4505c", isDark(look.skin) ? -0.25 : 0) : mixHex(shade(look.skin, -0.22), "#a0524a", 0.3);
  const stubbleHex = mixHex(look.hairColor, shade(look.skin, -0.45), 0.4);
  const tintOpts = { lip: lin(lip), skin: lin(look.skin), female: look.female, stubble: beard?.stubble, stubbleColor: lin(stubbleHex), scalp: hair.scalpTint, hairColor: lin(mixHex(look.hairColor, look.skin, 0.25)) };
  const skinAt = (x, y, z, u, t) => headTint(x, y, z, u, t, body.head, tintOpts);
  add(headGeometry(body, skinAt), skinMaterial(look.skin, { vertexColors: true }));

  const eyes = buildEyes(body);
  add(eyes.sclera, solid("#f2eee6", { roughness: 0.12, clearcoat: 1 }));
  add(eyes.iris, irisMaterial(look.eyeColor));
  add(eyes.lids, skinM);
  add(eyes.lashes, solid("#141011", { roughness: 0.7 }));
  add(buildBrows(body), solid(shade(look.hairColor, -0.18), { roughness: 0.85 }));
  add(hair.build(skinAt, lin(look.hairColor)), hairMaterial(look.hairColor, hair.texture));
  add(hair.bands, solid("#18181c", { roughness: 0.5 }));
  if (beard?.build) add(beard.build(skinAt, lin(look.hairColor)), beardMaterial(look.hairColor));
  return people.set(key, { parts, hairOffset: hair.offset });
}

function feetParts(body, skin, pose) {
  const m = skinMaterial(skin);
  return [1, -1].map((side) => ({ geo: footGeometry(body, side, { pose }), mat: m, world: true }));
}

// ─── Clothes ──────────────────────────────────────────────────────────────────

const maxE = (fn, y) => {
  let m = 0;
  for (let k = 0; k < 24; k++) m = Math.max(m, fn(y, (k / 24) * Math.PI * 2 - Math.PI));
  return m;
};

const specOf = (item) => {
  if (!item) return null;
  const spec = garmentSpec(item, hashStr(String(item._id || item.id || item.name || item.category?.sub || "x")));
  if (spec.swatchUrl) spec.swatchUrl = assetUrl(spec.swatchUrl);
  if (spec.photoUrl) {
    spec.photoUrl = assetUrl(spec.photoUrl);
    // A shoe photo's average blends its sole, laces and upper into one muddy colour, so shoes keep their measured colours.
    const mean = spec.photoMode !== "shoe" && (spec.pattern === "solid" || spec.pattern === "denim") && photoMean(spec.photoUrl, spec.photoMode, spec.photoFlat);
    if (mean) Object.assign(spec, { color: mean, sheenScale: 0.5, key: `${spec.key}:${mean}` });
    // Sleeves and collars tile a bit of the photo's own fabric: the upload's swatch can take in a placket or pocket.
    const patch = spec.pattern !== "denim" && spec.pattern !== "graphic" && photoPatch(spec.photoUrl, spec.photoMode, spec.photoFlat);
    // A plain top tiles it only for a rib or knit its photo front shows; folds or creases in it would repeat.
    const ribbed = patch && spec.photoMode === "torso" && patch.weave > 0.025 && patch.weave > 1.2 * patch.uneven;
    if (patch && (spec.pattern !== "solid" || ribbed)) Object.assign(spec, { patch, key: `${spec.key}:patch` });
  }
  return spec;
};

const SHOE_PHOTO = new Set(["main", "accent", "sole", "heel"]);
const hasPhoto = (spec) => Boolean(spec?.photoUrl && photoReady(spec.photoUrl, spec.photoMode, spec.photoFlat));
/** Lays the item's photo onto its tagged parts when it's ready; otherwise the parts keep the item's colour. */
const withPhoto = (list, spec) => (hasPhoto(spec) ? projectPhoto(list, spec.photoMode, { plainBack: plainBack(spec) }) : list);

const BASE = {
  male: { top: { _id: "base-top", category: { main: "top", sub: "t-shirt" }, color: ["#5d616c"], fit: "slim" }, bottom: { _id: "base-bottom", category: { main: "bottom", sub: "shorts" }, color: ["#34363e"] } },
  female: { top: { _id: "base-top", category: { main: "top", sub: "tank top" }, color: ["#5d616c"], fit: "slim" }, bottom: { _id: "base-bottom", category: { main: "bottom", sub: "leggings" }, color: ["#34363e"] } },
};

const outfits = lru(40);
function clothesParts(body, outfit, { ghost }) {
  const o = outfit || {};
  const one = specOf(o.onepiece);
  let top = one ? null : specOf(o.top);
  let bottom = one ? null : specOf(o.bottom);
  const outer = specOf(o.outerwear);
  const shoes = specOf(o.footwear);
  const accessories = (o.accessories || []).filter(Boolean);
  const beltItem = accessories.find((a) => a.category?.sub === "belt");
  if (!ghost) {
    const base = BASE[body.female ? "female" : "male"];
    if (!one && !top) top = specOf(base.top);
    if (!one && !bottom) bottom = specOf(base.bottom);
  }
  const tucked = Boolean(top && bottom && TUCK_TOPS.has(top.sub) && (TUCK_BOTTOMS.has(bottom.sub) || beltItem));
  const photos = [one, top, bottom, outer, shoes].map((s) => (hasPhoto(s) ? 1 : 0)).join("");
  const key = [body.key, ghost ? "g" : "", tucked ? "t" : "", one?.key, top?.key, bottom?.key, outer?.key, shoes?.key, photos].join("|");
  const hit = outfits.get(key);
  if (hit) return hit;

  const parts = [];
  const push = (list, spec) => withPhoto(list, spec).forEach((p) => parts.push({ geo: p.geo, mat: garmentMaterial(p.mat, spec, p) }));
  let topRes = null;
  let bottomRes = null;
  let oneRes = null;
  if (one) {
    oneRes = buildOnePiece(body, one);
    push(oneRes.parts, one);
  } else {
    if (tucked) {
      topRes = buildTop(body, top, { tucked: true });
      bottomRes = buildBottom(body, bottom, { tuckedTop: true, under: maxE(topRes.e, body.y.waist - 0.02) + 0.002 });
    } else {
      bottomRes = bottom ? buildBottom(body, bottom, {}) : null;
      // Clear the waistband's rims, belt loops and pocket seams (about 5 mm proud of the shell) all the way down the hips.
      const under = bottomRes ? Math.max(...[bottomRes.waistY - 0.01, bottomRes.waistY - 0.04, body.y.hip + 0.03, body.y.hip].map((y) => maxE(bottomRes.e, y))) + 0.005 : 0;
      topRes = top ? buildTop(body, top, { under, legPad: bottomRes?.legPad }) : null;
    }
    if (topRes) {
      const t = top.pattern === "graphic" ? { ...top, decalV: body.y.chest - topRes.hem + 0.015, key: `${top.key}:dv${body.key}` } : top;
      push(topRes.parts, t);
    }
    if (bottomRes) push(bottomRes.parts, bottom);
  }
  let outerRes = null;
  if (outer) {
    const under = (y, t) => Math.max(topRes ? topRes.e(y, t) : 0.004, bottomRes ? (bottomRes.e(y, t) + 0.004) * (1 - smooth(bottomRes.waistY - 0.01, bottomRes.waistY + 0.05, y)) : 0, one ? 0.016 : 0);
    const bottomPad = bottomRes?.legPad;
    const legPad = bottomPad ? (t) => bottomPad(t) + (topRes && !tucked ? 0.007 : 0) : null;
    outerRes = buildOuter(body, outer, { under, legPad });
    push(outerRes.parts, outer);
  }
  const pose = shoes ? shoePose(body, shoes.sub) : footPose(body, 0);
  let bare = !shoes;
  if (shoes) {
    const sr = buildShoes(body, shoes, pose);
    const tagged = sr.parts.map((p) => (typeof p.mat === "string" && SHOE_PHOTO.has(p.mat) ? { ...p, photo: true } : p));
    withPhoto(tagged, shoes).forEach((p) => parts.push({ geo: p.geo, mat: shoeMaterial(p.mat, shoes, p), world: true }));
    bare = sr.bare;
  }

  const sleeves = [topRes?.sleeve, outerRes?.sleeve, oneRes?.sleeve].filter((s) => s && s.t1 > 0.9);
  const shoulderY = body.y.shoulder - 0.03;
  const clothes = Math.max(topRes ? maxE(topRes.e, shoulderY) : 0, outerRes ? maxE(outerRes.e, shoulderY) : 0, one ? 0.012 : 0);
  const beltY = bottomRes?.beltY;
  const beltVisible = bottomRes && (tucked || !topRes || topRes.hem > beltY + 0.01);
  return outfits.set(key, {
    parts,
    pose,
    bare,
    wristE: sleeves.length ? Math.max(...sleeves.map((s) => s.e)) + 0.002 : 0,
    clothes: Math.ceil(clothes / 0.004) * 0.004,
    ctx: {
      belt: beltVisible ? { y: beltY, e: maxE(bottomRes.e, beltY) + 0.0015 } : null,
      collar: topRes?.collar || null,
      topE: topRes?.e || null,
    },
  });
}

function accessoryParts(body, outfit, cl, hairOffset) {
  const parts = [];
  const o = outfit || {};
  const ctx = { ...cl.ctx, hairOffset, wristE: cl.wristE };
  if (o.watch) {
    const dialPhoto = o.watch.cutoutUrl ? assetUrl(o.watch.cutoutUrl) : null;
    buildWatch(body, o.watch, { over: cl.wristE, dialPhoto: dialPhoto && photoReady(dialPhoto, "dial") ? dialPhoto : null }).forEach((p) => parts.push({ geo: p.geo, mat: extraMaterial(p.mat) }));
  }
  for (const item of (o.accessories || []).filter(Boolean)) {
    if (item.category?.sub === "belt" && !ctx.belt) continue;
    buildAccessory(body, item, ctx).forEach((p) => parts.push({ geo: p.geo, mat: typeof p.mat === "object" ? extraMaterial(p.mat) : solid("#888888") }));
  }
  return parts;
}

// ─── Public ───────────────────────────────────────────────────────────────────

/** Item photos and swatches the outfit needs; snapshots wait for these so the real clothes are never missing. */
export function outfitReady(outfit) {
  const specs = [outfit?.top, outfit?.bottom, outfit?.onepiece, outfit?.outerwear, outfit?.footwear].filter(Boolean).map(specOf);
  const watch = outfit?.watch?.cutoutUrl ? assetUrl(outfit.watch.cutoutUrl) : null;
  return Promise.all([
    ...specs.filter((s) => s.swatchUrl && s.pattern !== "solid" && s.pattern !== "denim").map((s) => loadSwatch(s.swatchUrl)),
    ...specs.filter((s) => s.photoUrl).map((s) => preparePhoto(s.photoUrl, s.photoMode, { flatten: s.photoFlat })),
    watch ? preparePhoto(watch, "dial") : null,
  ]);
}

/**
 * Builds the 3D "My Model" wearing an outfit. Returns a THREE.Group (shared, cached geometry — don't dispose it)
 * plus the numbers a camera needs. `ghost` renders only the clothes, like a product shot.
 */
export function buildAvatar(profile, outfit, opts = {}) {
  const look = lookOf(profile, opts);
  const body = bodyFor(look);
  const ghost = Boolean(opts.ghost);
  const cl = clothesParts(body, outfit, { ghost });
  const lift = cl.pose.lift || 0;
  const capped = (outfit?.accessories || []).some((a) => a?.category?.sub === "cap");
  const person = ghost ? null : personParts(body, { ...look, capped }, cl.clothes);
  const list = [
    ...(person ? person.parts : []),
    ...(!ghost && cl.bare ? feetParts(body, look.skin, cl.pose) : []),
    ...cl.parts,
    ...accessoryParts(body, outfit, cl, person?.hairOffset),
  ];
  const group = new THREE.Group();
  const raised = new THREE.Group();
  raised.position.y = lift;
  group.add(raised);
  for (const p of list) {
    const mesh = new THREE.Mesh(p.geo, p.mat);
    (p.world ? group : raised).add(mesh);
  }
  return { group, body, lift, height: body.H + lift, look };
}

export const MEASURE_H = 2.05;

/** Camera target and distance for a framing (vertical fov in degrees). */
export function framing(model, kind = "full", fov = 30, aspect = 0.6) {
  const { body, lift } = model;
  const tan = Math.tan(((fov / 2) * Math.PI) / 180);
  const fit = (h, w) => Math.max(h / 2 / tan, w / 2 / (tan * aspect));
  if (kind === "head") {
    const c = body.head.center;
    return { target: [0, c[1] + lift - 0.004, 0], distance: fit(0.4 * body.s, 0.3 * body.s) };
  }
  if (kind === "bust") {
    return { target: [0, body.y.chest + lift + 0.1 * body.s, 0], distance: fit(0.72 * body.s, 0.62 * body.s) };
  }
  if (kind === "feet") return { target: [0, 0.09 * body.s, 0.03 * body.s], distance: fit(0.3 * body.s, 0.5 * body.s) };
  if (kind === "wrist") {
    const { p } = body.armFrame(0.93);
    return { target: [p[0], p[1] + lift, p[2]], distance: fit(0.16 * body.s, 0.16 * body.s) };
  }
  if (kind === "fit") {
    const box = new THREE.Box3().setFromObject(model.group);
    if (box.isEmpty()) return framing(model, "full", fov, aspect);
    const c = box.getCenter(new THREE.Vector3());
    const sz = box.getSize(new THREE.Vector3());
    return { target: c.toArray(), distance: fit(sz.y * 1.12, Math.max(sz.x, sz.z) * 1.12) + sz.z / 2 };
  }
  // A fixed 2.05 m frame, so taller and shorter models really look taller and shorter.
  if (kind === "measure") return { target: [0, MEASURE_H * 0.5, 0], distance: fit(MEASURE_H * 1.04, 0.95) };
  const H = model.height;
  return { target: [0, H * 0.5, 0], distance: fit(H * 1.06, 0.75 * body.s) };
}

export { FABRIC_OF };
