import * as THREE from "three";
import { colorHex, shade } from "@shared/colors.js";
import { canvasSwatch, graphicDecal, patternMap, reliefMap, strandMap, swatchMap } from "./textures";

const cache = new Map();
const memo = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};
export const hex = (c, fallback = "#808080") => (!c ? fallback : c.startsWith?.("#") ? c : colorHex(c));

export function skinMaterial(skinHex, { vertexColors = false } = {}) {
  return memo(`skin:${skinHex}:${vertexColors}`, () => new THREE.MeshPhysicalMaterial({
    color: vertexColors ? "#ffffff" : skinHex,
    vertexColors,
    roughness: 0.56,
    sheen: 0.35,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color(shade(skinHex, 0.25)),
    clearcoat: 0.06,
    clearcoatRoughness: 0.6,
  }));
}

// Hair and beard take their colour from vertex colours (which blend into the scalp or stubble at faded and thin
// edges); the strand map adds locks and strands, and its mean is divided back out so the chosen colour holds.
const unMean = (map) => new THREE.Color().setScalar(1 / (map.userData.mean || 1));

export function hairMaterial(hairHex, texture = "straight", shine = 0) {
  return memo(`hair:${hairHex}:${texture}:${shine}`, () => {
    const curly = texture === "curly" || texture === "coily";
    const map = strandMap(curly ? "curls" : "hair");
    return new THREE.MeshPhysicalMaterial({
      color: unMean(map),
      vertexColors: true,
      map,
      roughness: curly ? 0.74 : 0.5 - shine * 0.12,
      // A highlight band running round the head, across the strands, as on real hair.
      anisotropy: curly ? 0.25 : 0.7,
      specularIntensity: 0.7,
      sheen: curly ? 0.25 : 0.3,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(shade(hairHex, 0.22)),
      normalMap: reliefMap(curly ? (texture === "coily" ? "coils" : "curls") : "hair"),
      normalScale: new THREE.Vector2(0.4, 0.4),
      side: THREE.DoubleSide,
    });
  });
}

export function beardMaterial(hairHex) {
  return memo(`beard:${hairHex}`, () => {
    const map = strandMap("beard");
    return new THREE.MeshPhysicalMaterial({
      color: unMean(map),
      vertexColors: true,
      map,
      roughness: 0.86,
      specularIntensity: 0.3,
      sheen: 0.3,
      sheenColor: new THREE.Color(shade(hairHex, 0.35)),
      normalMap: reliefMap("beard"),
      normalScale: new THREE.Vector2(0.9, 0.9),
      side: THREE.DoubleSide,
    });
  });
}

export const solid = (color, opts = {}) => memo(`solid:${color}:${JSON.stringify(opts)}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, ...opts }));
export const metal = (color = "#d5d8de", roughness = 0.28) => memo(`metal:${color}:${roughness}`, () => new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness, clearcoat: 0.3 }));
export const glass = (color = "#1b1d22") => memo(`glass:${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.88, clearcoat: 1 }));

// Fabric families: relief normal map, roughness and sheen by garment type.
const FABRIC = {
  jersey: { relief: "jersey", roughness: 0.92, sheen: 0.6, normal: 0.55 },
  pique: { relief: "weave", roughness: 0.9, sheen: 0.5, normal: 0.7 },
  rib: { relief: "rib", roughness: 0.9, sheen: 0.55, normal: 0.8 },
  fleece: { relief: "fleece", roughness: 0.96, sheen: 0.85, normal: 0.6 },
  knit: { relief: "cable", roughness: 0.95, sheen: 0.8, normal: 0.9 },
  woven: { relief: "weave", roughness: 0.8, sheen: 0.35, normal: 0.45 },
  linen: { relief: "linen", roughness: 0.88, sheen: 0.4, normal: 0.6 },
  denim: { relief: "twill", roughness: 0.9, sheen: 0.3, normal: 0.85 },
  twill: { relief: "twill", roughness: 0.82, sheen: 0.35, normal: 0.45 },
  wool: { relief: "twill", roughness: 0.86, sheen: 0.55, normal: 0.35 },
  silk: { relief: "satin", roughness: 0.32, sheen: 1, normal: 0.3, sheenRoughness: 0.25 },
  leather: { relief: "leather", roughness: 0.42, sheen: 0.1, normal: 0.5, clearcoat: 0.35 },
  suede: { relief: "suede", roughness: 0.98, sheen: 0.9, normal: 0.5 },
  nylon: { relief: "satin", roughness: 0.35, sheen: 0.4, normal: 0.3, clearcoat: 0.5 },
  mesh: { relief: "mesh", roughness: 0.85, sheen: 0.4, normal: 0.8 },
  rubber: { relief: null, roughness: 0.75, sheen: 0, normal: 0 },
};

export const FABRIC_OF = {
  "t-shirt": "jersey", "graphic tee": "jersey", polo: "pique", shirt: "woven", "formal shirt": "woven", "linen shirt": "linen", blouse: "silk",
  "tank top": "rib", "crop top": "rib", hoodie: "fleece", sweatshirt: "fleece", sweater: "knit", turtleneck: "rib", kurta: "woven", kurti: "woven",
  jeans: "denim", trousers: "wool", chinos: "twill", joggers: "fleece", "cargo pants": "twill", shorts: "twill", skirt: "woven", "midi skirt": "woven",
  leggings: "jersey", "wide-leg pants": "woven", churidar: "woven", palazzo: "silk",
  dress: "woven", "maxi dress": "silk", "bodycon dress": "rib", jumpsuit: "woven", saree: "silk", lehenga: "silk", sherwani: "silk", "co-ord set": "linen",
  jacket: "twill", "denim jacket": "denim", "bomber jacket": "nylon", "leather jacket": "leather", blazer: "wool", coat: "wool", "trench coat": "twill",
  "puffer jacket": "nylon", cardigan: "knit", "nehru jacket": "silk", raincoat: "nylon",
  sneakers: "leather", "sports shoes": "mesh", "formal shoes": "leather", loafers: "suede", boots: "leather", sandals: "leather",
  heels: "leather", flats: "leather", juttis: "silk", kolhapuris: "leather",
};

/** Material for a wardrobe item. `role` picks a variant: main | accent | trim (ribbed edges) | lining. */
export function fabricMaterial(spec, role = "main", { onTexture } = {}) {
  const fam = FABRIC[role === "trim" ? "rib" : spec.fabric] || FABRIC.woven;
  const base = role === "accent" ? spec.accent : role === "lining" ? shade(spec.color, -0.25) : spec.color;
  const key = `fab:${spec.key}:${role}`;
  return memo(key, () => {
    const usePattern = role === "main" && spec.pattern !== "solid";
    let map = null;
    // A graphic's swatch is a crop of the print itself, so tiling it would repeat the print everywhere.
    const tiles = usePattern && spec.pattern !== "denim" && spec.pattern !== "graphic";
    if ((tiles || role === "main") && spec.patch) map = canvasSwatch(spec.key, spec.patch, spec.patch.tile);
    else if (tiles && spec.swatchUrl) map = swatchMap(spec.swatchUrl, onTexture, spec.color);
    if (!map && usePattern) map = spec.pattern === "graphic" ? graphicDecal(spec.color, spec.accent, spec.seed).clone() : patternMap(spec.pattern, spec.color, spec.accent, spec.seed);
    if (map && spec.pattern === "graphic" && spec.decalV !== undefined) {
      map.offset.set(0.5, 0.5 - spec.decalV / 0.34);
      map.needsUpdate = true;
    }
    const m = new THREE.MeshPhysicalMaterial({
      color: map ? "#ffffff" : base,
      map,
      roughness: fam.roughness,
      sheen: fam.sheen * (spec.sheenScale ?? 1),
      sheenRoughness: fam.sheenRoughness ?? 0.6,
      sheenColor: new THREE.Color(shade(base, 0.35)),
      normalMap: fam.relief ? reliefMap(fam.relief) : null,
      normalScale: new THREE.Vector2(fam.normal, fam.normal),
      clearcoat: fam.clearcoat || 0,
      clearcoatRoughness: 0.4,
      side: THREE.DoubleSide,
    });
    return m;
  });
}

/** The item's own photo laid on the model (map on uv1), keeping the fabric's relief and sheen. */
export function photoMaterial(spec, map, { gloss = 0 } = {}) {
  const fam = FABRIC[spec.fabric] || FABRIC.woven;
  return memo(`photo:${spec.key}:${map.uuid}:${gloss}`, () => new THREE.MeshPhysicalMaterial({
    color: "#ffffff",
    map,
    roughness: gloss ? 0.5 - gloss * 0.3 : fam.roughness,
    // Fabric sheen on leather reads as a grey haze over dark shoes.
    sheen: gloss ? 0 : fam.sheen * 0.5,
    sheenRoughness: fam.sheenRoughness ?? 0.6,
    sheenColor: new THREE.Color(shade(spec.color, 0.3)),
    normalMap: fam.relief ? reliefMap(fam.relief) : null,
    normalScale: new THREE.Vector2(fam.normal * 0.6, fam.normal * 0.6),
    clearcoat: gloss || fam.clearcoat || 0,
    clearcoatRoughness: 0.35,
    side: THREE.DoubleSide,
  }));
}

export function soleMaterial(color = "#f2f2ee") {
  return memo(`sole:${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.7 }));
}
export function leatherMaterial(color, gloss = 0.4) {
  return memo(`leather:${color}:${gloss}`, () => new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.5 - gloss * 0.3,
    clearcoat: gloss,
    clearcoatRoughness: 0.25,
    normalMap: reliefMap("leather"),
    normalScale: new THREE.Vector2(0.4, 0.4),
  }));
}
export function textureMaterial(map, opts = {}) {
  return new THREE.MeshPhysicalMaterial({ map, roughness: 0.4, ...opts });
}
