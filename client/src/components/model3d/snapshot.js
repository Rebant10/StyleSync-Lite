import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildAvatar, framing, lookOf, outfitReady } from "./avatar";
import { garmentSpec } from "./garments";

// One shared offscreen renderer turns models into images for lists and thumbnails, so a page full of
// outfit cards costs one WebGL context instead of dozens.

const FOV = 30;
let R = null;

function blobShadow() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, "rgba(20,14,10,0.55)");
  g.addColorStop(0.5, "rgba(20,14,10,0.22)");
  g.addColorStop(1, "rgba(20,14,10,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.0006;
  return m;
}

function ensure() {
  if (R && R.count < 80) return R;
  if (R) {
    R.renderer.dispose();
    R.renderer.forceContextLoss();
  }
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;
  pm.dispose();
  scene.add(new THREE.HemisphereLight("#ffffff", "#6e655c", 0.45));
  const key = new THREE.DirectionalLight("#ffffff", 2.1);
  key.position.set(2.2, 3.4, 3);
  const fill = new THREE.DirectionalLight("#dfe6ff", 0.55);
  fill.position.set(-3, 2.2, 1.2);
  const rim = new THREE.DirectionalLight("#fff4e6", 1.5);
  rim.position.set(0.4, 3, -3.6);
  scene.add(key, fill, rim);
  const shadow = blobShadow();
  scene.add(shadow);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 40);
  R = { renderer, scene, camera, shadow, count: 0 };
  return R;
}

const cache = new Map();
const MAX = 160;
const remember = (key, p) => {
  cache.set(key, p);
  if (cache.size > MAX) {
    const [k, old] = cache.entries().next().value;
    cache.delete(k);
    old.then((u) => u && URL.revokeObjectURL(u)).catch(() => {});
  }
  return p;
};

const itemKey = (item) => (item ? garmentSpec(item, 1).key + (item.watch ? JSON.stringify(item.watch) : "") : "");
export function snapshotKey({ profile, outfit, kind = "full", width, height, ghost, opts, azimuth }) {
  const o = outfit || {};
  return JSON.stringify([
    lookOf(profile, opts),
    ["top", "bottom", "onepiece", "outerwear", "footwear", "watch"].map((k) => itemKey(o[k])),
    (o.accessories || []).filter(Boolean).map(itemKey),
    kind, width, height, Boolean(ghost), azimuth,
  ]);
}

let chain = Promise.resolve();
const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 300 }) : setTimeout(r, 16)));

/** Renders the model to an image (object URL). Calls are queued so the page stays responsive. */
export function snapshot(args) {
  const key = snapshotKey(args);
  if (cache.has(key)) return cache.get(key);
  const job = chain.then(async () => {
    await idle();
    await Promise.race([outfitReady(args.outfit), new Promise((r) => setTimeout(r, 3000))]);
    return render(args);
  });
  chain = job.catch(() => {});
  return remember(key, job);
}

async function render({ profile, outfit, kind = "full", width = 300, height = 520, ghost = false, opts, azimuth }) {
  const { renderer, scene, camera, shadow } = ensure();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);
  const model = buildAvatar(profile, outfit, { ...opts, ghost });
  scene.add(model.group);
  shadow.visible = !ghost && kind === "full";
  const f = framing(model, ghost ? "fit" : kind, FOV, width / height);
  const az = azimuth ?? (ghost ? 0.5 : kind === "full" ? 0.32 : 0.2);
  const [x, y, z] = f.target;
  camera.aspect = width / height;
  camera.position.set(x + Math.sin(az) * f.distance, y + (kind === "full" ? 0.06 : 0.01) + (ghost ? 0.15 : 0), z + Math.cos(az) * f.distance);
  camera.lookAt(x, y, z);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  scene.remove(model.group);
  R.count++;
  const blob = await new Promise((res) => renderer.domElement.toBlob(res, "image/webp", 0.92));
  if (!blob) throw new Error("Snapshot failed");
  return URL.createObjectURL(blob);
}
