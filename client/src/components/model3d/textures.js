import * as THREE from "three";
import { colorHex, shade } from "@shared/colors.js";
import { rng } from "./geometry";

// Every texture is drawn on a canvas at runtime (no downloads) and cached. UVs on the model are in
// metres, so `repeat` = 1 / tile size gives each fabric its real-world scale.

const cache = new Map();
const memo = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};

function canvas(size) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  return c;
}

/** Turns a grayscale height canvas into a tangent-space normal map. */
function heightToNormal(src, strength = 2) {
  const { width: w, height: h } = src;
  const sd = src.getContext("2d").getImageData(0, 0, w, h).data;
  const out = canvas(w);
  const ctx = out.getContext("2d");
  const img = ctx.createImageData(w, h);
  const H = (x, y) => sd[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const k = (y * w + x) * 4;
      img.data[k] = ((-dx / l) * 0.5 + 0.5) * 255;
      img.data[k + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      img.data[k + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function toTexture(c, { tile = 0.02, color = false, mirror = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
  t.repeat.set(1 / tile, 1 / tile);
  t.anisotropy = 4;
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

function drawHeight(size, draw) {
  const c = canvas(size);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);
  draw(ctx, size);
  return c;
}

// ─── Fabric surface relief ───────────────────────────────────────────────────

const RELIEF = {
  jersey: { tile: 0.012, strength: 2.2, draw(ctx, n) {
    const cols = 12;
    const rows = 16;
    const w = n / cols;
    const h = n / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = c * w + w / 2;
      const y = r * h + h / 2;
      const g = ctx.createRadialGradient(x - w * 0.18, y, 0, x - w * 0.18, y, w * 0.45);
      g.addColorStop(0, "#d0d0d0");
      g.addColorStop(1, "#606060");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x - w * 0.18, y, w * 0.22, h * 0.62, 0.35, 0, Math.PI * 2);
      ctx.ellipse(x + w * 0.18, y, w * 0.22, h * 0.62, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  } },
  rib: { tile: 0.016, strength: 3, draw(ctx, n) {
    const cols = 8;
    for (let c = 0; c < cols; c++) {
      const g = ctx.createLinearGradient((c / cols) * n, 0, ((c + 1) / cols) * n, 0);
      g.addColorStop(0, "#404040");
      g.addColorStop(0.5, "#e0e0e0");
      g.addColorStop(1, "#404040");
      ctx.fillStyle = g;
      ctx.fillRect((c / cols) * n, 0, n / cols, n);
    }
  } },
  cable: { tile: 0.07, strength: 3.2, draw(ctx, n) {
    RELIEF.rib.draw(ctx, n);
    for (const cx of [n * 0.25, n * 0.75]) {
      for (let k = 0; k < 4; k++) {
        const y = (k / 4) * n;
        ctx.strokeStyle = "#f0f0f0";
        ctx.lineWidth = n * 0.07;
        ctx.beginPath();
        ctx.moveTo(cx - n * 0.07, y);
        ctx.bezierCurveTo(cx - n * 0.07, y + n * 0.12, cx + n * 0.07, y + n * 0.13, cx + n * 0.07, y + n * 0.25);
        ctx.moveTo(cx + n * 0.07, y);
        ctx.bezierCurveTo(cx + n * 0.07, y + n * 0.12, cx - n * 0.07, y + n * 0.13, cx - n * 0.07, y + n * 0.25);
        ctx.stroke();
      }
    }
  } },
  twill: { tile: 0.01, strength: 2.6, draw(ctx, n) {
    ctx.lineWidth = n / 20;
    for (let i = -n; i < n * 2; i += n / 10) {
      ctx.strokeStyle = "#c8c8c8";
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + n, n);
      ctx.stroke();
    }
    const r = rng(7);
    for (let k = 0; k < 400; k++) {
      ctx.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.18)";
      ctx.fillRect(r() * n, r() * n, 1 + r() * 3, 8 + r() * 30);
    }
  } },
  weave: { tile: 0.006, strength: 1.6, draw(ctx, n) {
    const k = 8;
    const s = n / k;
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) {
      const horiz = (x + y) % 2 === 0;
      const g = horiz ? ctx.createLinearGradient(0, y * s, 0, (y + 1) * s) : ctx.createLinearGradient(x * s, 0, (x + 1) * s, 0);
      g.addColorStop(0, "#6a6a6a");
      g.addColorStop(0.5, "#c4c4c4");
      g.addColorStop(1, "#6a6a6a");
      ctx.fillStyle = g;
      ctx.fillRect(x * s, y * s, s, s);
    }
  } },
  linen: { tile: 0.02, strength: 2, draw(ctx, n) {
    RELIEF.weave.draw(ctx, n);
    const r = rng(11);
    for (let k = 0; k < 70; k++) {
      ctx.fillStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},0.25)`;
      if (r() > 0.5) ctx.fillRect(0, r() * n, n, 1 + r() * 3);
      else ctx.fillRect(r() * n, 0, 1 + r() * 3, n);
    }
  } },
  fleece: { tile: 0.03, strength: 1.2, draw(ctx, n) {
    const r = rng(3);
    for (let k = 0; k < 2500; k++) {
      ctx.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},0.12)`;
      ctx.beginPath();
      ctx.arc(r() * n, r() * n, 1 + r() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } },
  leather: { tile: 0.04, strength: 1.6, draw(ctx, n) {
    const r = rng(5);
    for (let k = 0; k < 900; k++) {
      ctx.strokeStyle = `rgba(0,0,0,${0.15 + r() * 0.2})`;
      ctx.lineWidth = 1 + r();
      const x = r() * n;
      const y = r() * n;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (r() - 0.5) * 20, y + (r() - 0.5) * 20, x + (r() - 0.5) * 26, y + (r() - 0.5) * 26);
      ctx.stroke();
    }
  } },
  suede: { tile: 0.03, strength: 0.8, draw: (ctx, n) => RELIEF.fleece.draw(ctx, n) },
  mesh: { tile: 0.012, strength: 3, draw(ctx, n) {
    const k = 6;
    const s = n / k;
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) {
      ctx.fillStyle = "#e8e8e8";
      ctx.fillRect(x * s, y * s, s, s);
      ctx.fillStyle = "#303030";
      ctx.beginPath();
      ctx.ellipse(x * s + s / 2 + (y % 2) * s * 0.5, y * s + s / 2, s * 0.3, s * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } },
  quilt: { tile: 0.05, strength: 1.5, draw(ctx, n) {
    ctx.fillStyle = "#c0c0c0";
    ctx.fillRect(0, 0, n, n);
    ctx.strokeStyle = "#303030";
    ctx.lineWidth = n * 0.02;
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      ctx.moveTo(0, (k / 6) * n);
      ctx.lineTo(n, (k / 6) * n + n / 6);
      ctx.stroke();
    }
  } },
  satin: { tile: 0.02, strength: 0.4, draw(ctx, n) {
    const r = rng(9);
    for (let k = 0; k < 60; k++) {
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(0, r() * n, n, 1 + r() * 2);
    }
  } },
  hair: { tile: 0.05, strength: 3.2, draw(ctx, n) {
    const r = rng(13);
    for (let k = 0; k < 900; k++) {
      const x = r() * n;
      const v = Math.round(60 + r() * 160);
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      ctx.lineWidth = 0.6 + r() * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, -10);
      ctx.bezierCurveTo(x + (r() - 0.5) * 10, n * 0.33, x + (r() - 0.5) * 10, n * 0.66, x + (r() - 0.5) * 6, n + 10);
      ctx.stroke();
    }
  } },
  curls: { tile: 0.03, strength: 3.4, draw(ctx, n) {
    const r = rng(17);
    for (let k = 0; k < 240; k++) {
      const x = r() * n;
      const y = r() * n;
      const rad = n * (0.03 + r() * 0.04);
      ctx.strokeStyle = r() > 0.5 ? "#e8e8e8" : "#303030";
      ctx.lineWidth = 1.5 + r() * 2;
      ctx.beginPath();
      ctx.arc(x, y, rad, r() * 6, r() * 6 + 4.5);
      ctx.stroke();
    }
  } },
  coils: { tile: 0.015, strength: 3, draw: (ctx, n) => RELIEF.curls.draw(ctx, n) },
  beard: { tile: 0.02, strength: 2.6, draw(ctx, n) {
    const r = rng(19);
    for (let k = 0; k < 700; k++) {
      const x = r() * n;
      const y = r() * n;
      const v = Math.round(50 + r() * 170);
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      ctx.lineWidth = 1 + r() * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (r() - 0.5) * 12, y + 8, x + (r() - 0.5) * 14, y + 14 + r() * 10);
      ctx.stroke();
    }
  } },
};

export function reliefMap(kind) {
  const spec = RELIEF[kind];
  if (!spec) return null;
  return memo(`relief:${kind}`, () => toTexture(heightToNormal(drawHeight(256, spec.draw), spec.strength), { tile: spec.tile }));
}

// ─── Hair strands (brightness, multiplied with the hair's vertex colours) ─────

const STRANDS = {
  // Locks a few millimetres wide, each a bundle of finer strands; v runs along the hair.
  hair: { tile: [0.05, 0.16], draw(ctx, n, r) {
    for (let k = 0; k < 22; k++) {
      const x = (k / 22) * n + (r() - 0.5) * 6;
      const v = Math.round(150 + r() * 105);
      ctx.strokeStyle = `rgba(${v},${v},${v},0.55)`;
      ctx.lineWidth = (n / 22) * (0.8 + r() * 0.8);
      ctx.beginPath();
      ctx.moveTo(x, -10);
      ctx.bezierCurveTo(x + (r() - 0.5) * 14, n * 0.33, x + (r() - 0.5) * 14, n * 0.66, x, n + 10);
      ctx.stroke();
    }
    for (let k = 0; k < 700; k++) {
      const x = r() * n;
      const v = Math.round(95 + r() * 160);
      ctx.strokeStyle = `rgba(${v},${v},${v},0.7)`;
      ctx.lineWidth = 0.5 + r() * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, -10);
      ctx.bezierCurveTo(x + (r() - 0.5) * 8, n * 0.33, x + (r() - 0.5) * 8, n * 0.66, x + (r() - 0.5) * 5, n + 10);
      ctx.stroke();
    }
  } },
  beard: { tile: [0.022, 0.022], draw(ctx, n, r) {
    for (let k = 0; k < 900; k++) {
      const x = r() * n;
      const y = r() * n;
      const v = Math.round(90 + r() * 165);
      ctx.strokeStyle = `rgba(${v},${v},${v},0.75)`;
      ctx.lineWidth = 0.8 + r() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (r() - 0.5) * 12, y + 8, x + (r() - 0.5) * 14, y + 14 + r() * 12);
      ctx.stroke();
    }
  } },
  curls: { tile: [0.03, 0.03], draw(ctx, n, r) {
    for (let k = 0; k < 320; k++) {
      const v = Math.round(110 + r() * 145);
      ctx.strokeStyle = `rgba(${v},${v},${v},0.7)`;
      ctx.lineWidth = 1.5 + r() * 2.5;
      ctx.beginPath();
      ctx.arc(r() * n, r() * n, n * (0.025 + r() * 0.04), r() * 6, r() * 6 + 4.5);
      ctx.stroke();
    }
  } },
};

/** Greyscale strand map; `mean` is its average brightness, so a material can divide it back out. */
export function strandMap(kind) {
  const spec = STRANDS[kind] || STRANDS.hair;
  return memo(`strands:${kind}`, () => {
    const n = 256;
    const c = canvas(n);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgb(205,205,205)";
    ctx.fillRect(0, 0, n, n);
    // Strokes wrap at the edges so the tile repeats without a seam.
    for (const dx of [-n, 0, n]) {
      ctx.save();
      ctx.translate(dx, 0);
      spec.draw(ctx, n, rng(kind.length * 7 + 3));
      ctx.restore();
    }
    const d = ctx.getImageData(0, 0, n, n).data;
    let sum = 0;
    for (let k = 0; k < d.length; k += 4) sum += d[k];
    const t = toTexture(c, { tile: spec.tile[0] });
    t.repeat.set(1 / spec.tile[0], 1 / spec.tile[1]);
    t.userData.mean = sum / (n * n * 255);
    return t;
  });
}

// ─── Colour patterns ──────────────────────────────────────────────────────────

const hexOf = (c) => (c?.startsWith?.("#") ? c : colorHex(c || "gray"));

function patternCanvas(pattern, base, accent, seed = 1) {
  const n = 256;
  const c = canvas(n);
  const ctx = c.getContext("2d");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, n, n);
  const r = rng(seed);
  switch (pattern) {
    case "striped": {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, n, n * 0.38);
      ctx.fillStyle = shade(accent, 0.15);
      ctx.fillRect(0, n * 0.62, n, n * 0.06);
      return { c, tile: 0.022 };
    }
    case "checked": {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, n, n * 0.32);
      ctx.fillRect(0, 0, n * 0.32, n);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = shade(base, 0.35);
      ctx.fillRect(0, n * 0.62, n, n * 0.05);
      ctx.fillRect(n * 0.62, 0, n * 0.05, n);
      ctx.globalAlpha = 1;
      return { c, tile: 0.055 };
    }
    case "printed": {
      for (let k = 0; k < 14; k++) {
        ctx.fillStyle = k % 3 ? accent : shade(accent, 0.35);
        const x = r() * n;
        const y = r() * n;
        const s = 8 + r() * 16;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(r() * 3);
        if (k % 2) ctx.fillRect(-s / 2, -s / 4, s, s / 2);
        else {
          ctx.beginPath();
          ctx.arc(0, 0, s / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      return { c, tile: 0.07 };
    }
    case "floral": {
      for (let k = 0; k < 9; k++) {
        const x = r() * n;
        const y = r() * n;
        const s = 14 + r() * 14;
        ctx.fillStyle = shade(accent, (r() - 0.5) * 0.4);
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5, s * 0.42, s * 0.26, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#f5d76e";
        ctx.beginPath();
        ctx.arc(x, y, s * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = shade(base, -0.3);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + s * 0.8, y + s * 0.6);
        ctx.quadraticCurveTo(x + s * 1.4, y + s, x + s * 1.2, y + s * 1.6);
        ctx.stroke();
      }
      return { c, tile: 0.09 };
    }
    case "embroidered": {
      const gold = "#d6b25e";
      ctx.strokeStyle = gold;
      ctx.fillStyle = gold;
      ctx.lineWidth = 2.2;
      for (const [x, y] of [[n * 0.25, n * 0.25], [n * 0.75, n * 0.75]]) {
        for (let p = 0; p < 8; p++) {
          const a = (p / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * 16, y + Math.sin(a) * 16, 9, 4, a, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const [x, y] of [[n * 0.75, n * 0.25], [n * 0.25, n * 0.75]]) {
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      return { c, tile: 0.06 };
    }
    case "denim": {
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = "rgba(255,255,255,0.11)";
      for (let k = -n; k < n * 2; k += 4) {
        ctx.beginPath();
        ctx.moveTo(k, 0);
        ctx.lineTo(k + n, n);
        ctx.stroke();
      }
      for (let k = 0; k < 220; k++) {
        ctx.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,30,0.06)";
        ctx.fillRect(r() * n, r() * n, 1, 30 + r() * 90);
      }
      return { c, tile: 0.03 };
    }
    case "graphic":
    default:
      return null;
  }
}

/** Colour map for a wardrobe item's print, or null when a flat colour is enough. */
export function patternMap(pattern, baseHex, accentHex, seed) {
  if (!pattern || pattern === "solid" || pattern === "graphic") return null;
  const base = hexOf(baseHex);
  const accent = hexOf(accentHex);
  return memo(`pat:${pattern}:${base}:${accent}:${seed || 1}`, () => {
    const p = patternCanvas(pattern, base, accent, seed);
    return p ? toTexture(p.c, { tile: p.tile, color: true }) : null;
  });
}

/** Chest print for graphic tees: a single decal drawn in UV metres around the centre front. */
export function graphicDecal(baseHex, accentHex, seed = 1) {
  const base = hexOf(baseHex);
  const accent = hexOf(accentHex);
  return memo(`graphic:${base}:${accent}:${seed}`, () => {
    const n = 512;
    const c = canvas(n);
    const ctx = c.getContext("2d");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, n, n);
    const r = rng(seed);
    const cx = n / 2;
    const cy = n * 0.52;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx, cy, n * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(accent, 0.4);
    for (let k = 0; k < 5; k++) ctx.fillRect(cx - n * 0.16 + k * n * 0.07, cy + n * 0.16, n * 0.045, n * (0.03 + r() * 0.04));
    ctx.strokeStyle = base;
    ctx.lineWidth = n * 0.018;
    ctx.beginPath();
    ctx.moveTo(cx - n * 0.09, cy + n * 0.03);
    ctx.lineTo(cx, cy - n * 0.08);
    ctx.lineTo(cx + n * 0.09, cy + n * 0.03);
    ctx.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    const size = 0.34;
    t.repeat.set(1 / size, 1 / size);
    t.offset.set(0.5, -0.33 / size + 0.5);
    t.needsUpdate = true;
    return t;
  });
}

/** Photo swatch of the real garment (cropped from the user's photo), tiled so prints carry over. */
const swatchImages = new Map();
const loadedImages = new Map();
export function loadSwatch(url) {
  if (!url) return Promise.resolve(null);
  if (!swatchImages.has(url)) {
    swatchImages.set(url, new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        loadedImages.set(url, img);
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = url;
    }));
  }
  return swatchImages.get(url);
}

export function swatchMap(url, onLoad, placeholderHex = "#808080") {
  if (!url) return null;
  return memo(`swatch:${url}`, () => {
    const ph = canvas(4);
    const ctx = ph.getContext("2d");
    ctx.fillStyle = hexOf(placeholderHex);
    ctx.fillRect(0, 0, 4, 4);
    const t = new THREE.Texture(loadedImages.get(url) || ph);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.repeat.set(1 / 0.12, 1 / 0.12);
    t.anisotropy = 4;
    t.needsUpdate = true;
    if (loadedImages.has(url)) return t;
    loadSwatch(url).then((img) => {
      if (!img) return;
      t.image = img;
      t.needsUpdate = true;
      onLoad?.(t);
    });
    return t;
  });
}

/** A fabric patch already drawn on a canvas (cut from the prepared item photo), tiled like a swatch; `tile` is its size in metres. */
export function canvasSwatch(key, c, tile = 0.12) {
  return memo(`patch:${key}`, () => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.repeat.set(1 / tile, 1 / tile);
    t.anisotropy = 4;
    return t;
  });
}

// ─── Watch dials ──────────────────────────────────────────────────────────────

const DIAL_HEX = { black: "#16181c", white: "#f4f4f0", "off-white": "#ece5d6", navy: "#1c2a4a", blue: "#1f4f9a", green: "#1f4d3a", silver: "#c9ccd2", gold: "#c9a24f", brown: "#5a3b26", gray: "#6c7078" };
const METAL_HEX = { silver: "#d5d8de", gold: "#d4af37", "rose gold": "#d79a86", black: "#2a2a2e", gunmetal: "#53565c" };

export function dialMap(sub, dial = "black", metal = "silver") {
  return memo(`dial:${sub}:${dial}:${metal}`, () => {
    const n = 256;
    const c = canvas(n);
    const ctx = c.getContext("2d");
    const bg = DIAL_HEX[dial] || dial || "#16181c";
    const ink = ["white", "off-white", "silver", "gold"].includes(dial) ? "#1a1a1a" : "#f2f2f2";
    const accent = METAL_HEX[metal] || "#d5d8de";
    const cx = n / 2;
    ctx.fillStyle = sub === "smartwatch" || sub === "digital watch" ? "#0b0c0e" : bg;
    ctx.fillRect(0, 0, n, n);
    if (sub === "smartwatch") {
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${n * 0.24}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("10:09", cx, n * 0.5);
      const rings = ["#fa114f", "#92e82a", "#1eeaef"];
      rings.forEach((col, i) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = n * 0.035;
        ctx.beginPath();
        ctx.arc(cx, n * 0.72, n * (0.12 - i * 0.04), -Math.PI / 2, -Math.PI / 2 + Math.PI * (1.4 - i * 0.3));
        ctx.stroke();
      });
    } else if (sub === "digital watch") {
      ctx.fillStyle = "#8fa38a";
      ctx.fillRect(n * 0.14, n * 0.3, n * 0.72, n * 0.4);
      ctx.fillStyle = "#1d241c";
      ctx.font = `bold ${n * 0.22}px monospace`;
      ctx.textAlign = "center";
      ctx.fillText("10:09", cx, n * 0.58);
    } else {
      if (sub === "diver watch") {
        ctx.fillStyle = shade(bg, -0.2);
        ctx.beginPath();
        ctx.arc(cx, cx, n * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cx, n * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ink;
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx + Math.sin(a) * n * 0.45, cx - Math.cos(a) * n * 0.45, n * (k === 0 ? 0.03 : 0.015), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const R = sub === "diver watch" ? n * 0.37 : n * 0.44;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        ctx.save();
        ctx.translate(cx + Math.sin(a) * R * 0.86, cx - Math.cos(a) * R * 0.86);
        ctx.rotate(a);
        ctx.fillStyle = sub === "dress watch" ? accent : ink;
        const big = k % 3 === 0;
        if (sub === "field watch") {
          ctx.font = `bold ${n * 0.09}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.rotate(-a);
          ctx.fillText(String(k === 0 ? 12 : k), 0, n * 0.03);
        } else ctx.fillRect(-n * (big ? 0.016 : 0.008), -n * (big ? 0.05 : 0.03), n * (big ? 0.032 : 0.016), n * (big ? 0.1 : 0.06));
        ctx.restore();
      }
      if (sub === "chronograph") {
        for (const [dx, dy] of [[-0.18, 0.05], [0.18, 0.05], [0, 0.22]]) {
          ctx.strokeStyle = ink;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx + dx * n, cx + dy * n, n * 0.08, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      const hand = (a, len, w, col) => {
        ctx.save();
        ctx.translate(cx, cx);
        ctx.rotate(a);
        ctx.fillStyle = col;
        ctx.fillRect(-w / 2, -len, w, len + n * 0.04);
        ctx.restore();
      };
      hand((10 / 12) * Math.PI * 2 + 0.07, R * 0.52, n * 0.035, sub === "dress watch" ? accent : ink);
      hand((9 / 60) * Math.PI * 2, R * 0.78, n * 0.024, sub === "dress watch" ? accent : ink);
      if (sub !== "dress watch") hand(Math.PI * 0.62, R * 0.86, n * 0.008, sub === "diver watch" ? "#e2452f" : ink);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  });
}

export { DIAL_HEX, METAL_HEX };
