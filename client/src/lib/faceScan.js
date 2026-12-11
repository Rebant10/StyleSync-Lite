import { analyseSkin, classifyFaceShape } from "@shared/grooming.js";

const WASM_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.1.1/wasm";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

// Face Mesh landmark indices.
const L = { top: 10, chin: 152, cheekL: 234, cheekR: 454, foreheadL: 54, foreheadR: 284, jawL: 172, jawR: 397, chinL: 149, chinR: 378 };
const SKIN_POINTS = [50, 280, 101, 330, 151, 9, 205, 425, 117, 346];
export const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
// Landmark 10 sits below the hairline; scale face length so ratios match hairline-to-chin proportions.
const HAIRLINE_SCALE = 1.16;

let landmarkerPromise = null;
let currentMode = null;

async function getLandmarker(mode) {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
      const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
      const opts = (delegate) => ({ baseOptions: { modelAssetPath: MODEL_URL, delegate }, runningMode: "IMAGE", numFaces: 1 });
      try {
        return await FaceLandmarker.createFromOptions(fileset, opts("GPU"));
      } catch {
        return await FaceLandmarker.createFromOptions(fileset, opts("CPU"));
      }
    })().catch((e) => {
      landmarkerPromise = null;
      throw e;
    });
    currentMode = "IMAGE";
  }
  const lm = await landmarkerPromise;
  if (currentMode !== mode) {
    await lm.setOptions({ runningMode: mode });
    currentMode = mode;
  }
  return lm;
}

export const preloadFaceModel = () => getLandmarker("IMAGE");

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Turn 478 normalised landmarks into the scale-free ratios the classifier expects. */
export function measure(landmarks, width, height) {
  const p = (i) => ({ x: landmarks[i].x * width, y: landmarks[i].y * height, z: landmarks[i].z * width });
  const faceWidth = dist(p(L.cheekL), p(L.cheekR));
  const jawWidth = dist(p(L.jawL), p(L.jawR));
  return {
    length: (dist(p(L.top), p(L.chin)) * HAIRLINE_SCALE) / faceWidth,
    jaw: jawWidth / faceWidth,
    forehead: dist(p(L.foreheadL), p(L.foreheadR)) / faceWidth,
    chinAngle: dist(p(L.chinL), p(L.chinR)) / jawWidth,
  };
}

function sampleSkin(ctx, landmarks, width, height) {
  const samples = [];
  for (const i of SKIN_POINTS) {
    const x = Math.round(landmarks[i].x * width);
    const y = Math.round(landmarks[i].y * height);
    const { data } = ctx.getImageData(Math.max(0, x - 2), Math.max(0, y - 2), 5, 5);
    for (let k = 0; k < data.length; k += 4) samples.push([data[k], data[k + 1], data[k + 2]]);
  }
  return samples;
}

const median = (arr) => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)];

function combine(frames) {
  const keys = ["length", "jaw", "forehead", "chinAngle"];
  return Object.fromEntries(keys.map((k) => [k, Math.round(median(frames.map((f) => f[k])) * 1000) / 1000]));
}

function result(measurements, skinSamples, landmarks) {
  return { measurements, ...classifyFaceShape(measurements), skin: analyseSkin(skinSamples), landmarks };
}

/** Analyse a still image (HTMLImageElement or canvas). */
export async function scanImage(img) {
  const lm = await getLandmarker("IMAGE");
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const out = lm.detect(canvas);
  const face = out.faceLandmarks?.[0];
  if (!face) throw new Error("No face found — use a well-lit, front-facing photo with your whole face visible.");
  return result(measure(face, w, h), sampleSkin(ctx, face, w, h), face);
}

/** Analyse a live video for `ms` milliseconds and average the measurements across frames. */
export async function scanVideo(video, { ms = 1800, onFrame } = {}) {
  const lm = await getLandmarker("VIDEO");
  const w = video.videoWidth;
  const h = video.videoHeight;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const frames = [];
  let skin = [];
  let last = null;
  const start = performance.now();
  while (performance.now() - start < ms) {
    const out = lm.detectForVideo(video, performance.now());
    const face = out.faceLandmarks?.[0];
    if (face) {
      frames.push(measure(face, w, h));
      last = face;
      if (frames.length % 4 === 1) {
        ctx.drawImage(video, 0, 0, w, h);
        skin = skin.concat(sampleSkin(ctx, face, w, h));
      }
      onFrame?.(face, (performance.now() - start) / ms);
    }
    await new Promise((r) => requestAnimationFrame(r));
  }
  if (frames.length < 3) throw new Error("Couldn't see your face clearly — face the camera in good light and try again.");
  return result(combine(frames), skin, last);
}
