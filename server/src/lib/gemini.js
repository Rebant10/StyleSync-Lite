import { GoogleGenAI } from "@google/genai";
import { config } from "../config.js";

let client = null;

// Tried in order when the configured model is retired, unknown to this key, overloaded, or out of free-tier quota
// (quotas are per model). Google retires models for new keys without notice, so keep several generations here.
const FALLBACKS = {
  text: ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-flash-lite-latest", "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-flash-latest"],
  // Answer in a few seconds without long thinking: used where someone is waiting on the result.
  fast: ["gemini-flash-lite-latest", "gemini-3.5-flash-lite"],
  image: ["gemini-3.1-flash-lite-image", "gemini-3.1-flash-image", "gemini-nano-banana-2.1", "gemini-2.5-flash-image"],
};
// How long a model is skipped after it fails. Retired models stay skipped until the server restarts.
// "unpaid" is a free-tier key asking for a model whose free quota is zero (image generation): it is checked
// again after a while in case billing was turned on.
const COOLDOWN_MS = { gone: Infinity, unpaid: 30 * 60_000, quota: 10 * 60_000, busy: 2 * 60_000, slow: 60_000 };
const health = new Map();
let imagesNeedBillingUntil = 0;

export const geminiEnabled = () => Boolean(config.geminiKey);

/** False once Google has said this key gets no image generation (a free-tier key), until the next re-check. */
export const geminiImagesAvailable = () => geminiEnabled() && Date.now() >= imagesNeedBillingUntil;

export class GeminiNeedsBilling extends Error {
  constructor() {
    super("Google doesn't give image generation any free quota, so this needs billing turned on for the Gemini key (Google AI Studio → Billing).");
    this.code = "GEMINI_BILLING";
  }
}

function ai() {
  if (!config.geminiKey) throw new Error("GEMINI_API_KEY is not configured");
  if (!client) client = new GoogleGenAI({ apiKey: config.geminiKey });
  return client;
}

export function parseJsonLoose(text) {
  const cleaned = String(text || "").replace(/```json|```/gi, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error("Gemini returned non-JSON output");
  }
}

const imagePart = ({ buffer, mimeType }) => ({
  inlineData: { data: Buffer.from(buffer).toString("base64"), mimeType: mimeType || "image/jpeg" },
});

class GeminiTimeout extends Error {}

/** Why a model can't serve right now, or null when the error is about the request itself. */
function unavailable(e) {
  if (e instanceof GeminiTimeout) return "slow";
  const status = Number(e?.status);
  const msg = String(e?.message);
  if (status === 404 || /\b(404|NOT_FOUND)\b|is not found|not supported|no longer available/i.test(msg)) return "gone";
  if ((status === 429 || /\b(429|RESOURCE_EXHAUSTED)\b/.test(msg)) && /free_tier\w*, limit: 0\b/.test(msg)) return "unpaid";
  if (status === 429 || /\b(429|RESOURCE_EXHAUSTED)\b/.test(msg)) return "quota";
  if (status === 503 || status === 500 || /\b(503|UNAVAILABLE)\b|overloaded|high demand/i.test(msg)) return "busy";
  return null;
}

const SHORT_REASON = { gone: "retired for this key", unpaid: "has no free tier", quota: "out of free quota", busy: "overloaded", slow: "too slow" };

/**
 * Runs the request on the first model in `chain` that is up, moving down the chain when one is retired,
 * overloaded, out of quota or too slow, and remembering that so later requests skip it straight away.
 */
async function generate(chain, request, { timeoutMs, attemptMs = timeoutMs }) {
  const deadline = Date.now() + timeoutMs;
  const now = Date.now();
  const up = [...new Set(chain)].filter((m) => !(health.get(m) > now));
  if (!up.length) throw new Error("every Gemini model is busy or out of quota right now");
  let last;
  const reasons = [];
  for (const model of up) {
    const left = deadline - Date.now();
    if (left < 3000) break;
    const budget = Math.min(attemptMs, left);
    try {
      const res = await withTimeout(ai().models.generateContent({ ...request, model }), budget);
      health.delete(model);
      return res;
    } catch (e) {
      const why = unavailable(e);
      if (!why) throw e;
      last = e;
      // A model only cut short by the overall deadline hasn't shown it's slow.
      if (why === "slow" && budget < attemptMs) break;
      health.set(model, Date.now() + COOLDOWN_MS[why]);
      reasons.push(why);
      console.warn(`[gemini] ${model} ${SHORT_REASON[why]}, trying the next model`);
    }
  }
  if (reasons.includes("unpaid") && reasons.every((r) => r === "unpaid" || r === "gone")) throw new GeminiNeedsBilling();
  throw new Error(`no Gemini model answered in time (${String(last?.message || "timed out").slice(0, 120)})`);
}

/**
 * Ask Gemini for strict JSON. `images` is an optional list of { buffer, mimeType }.
 * `fast` tries the quick models first, for short write-ups that a page is waiting on.
 */
export async function geminiJson(prompt, images = [], { timeoutMs = 25000, attemptMs, fast = false, temperature = 0.6 } = {}) {
  const parts = [...images.map(imagePart), { text: prompt }];
  const res = await generate(
    [...(fast ? FALLBACKS.fast : []), config.geminiTextModel, ...FALLBACKS.text],
    { contents: [{ role: "user", parts }], config: { responseMimeType: "application/json", temperature } },
    { timeoutMs, attemptMs },
  );
  return parseJsonLoose(res.text);
}

/** Generate or edit an image. Returns { mimeType, data(base64), text }. */
export async function geminiImage(prompt, images = [], { timeoutMs = 90000, attemptMs = 60000 } = {}) {
  if (!geminiImagesAvailable()) throw new GeminiNeedsBilling();
  const parts = [...images.map(imagePart), { text: prompt }];
  let res;
  try {
    res = await generate(
      [config.geminiImageModel, ...FALLBACKS.image],
      { contents: [{ role: "user", parts }], config: { responseModalities: ["IMAGE", "TEXT"] } },
      { timeoutMs, attemptMs },
    );
  } catch (e) {
    if (e instanceof GeminiNeedsBilling) imagesNeedBillingUntil = Date.now() + COOLDOWN_MS.unpaid;
    throw e;
  }
  const outParts = res.candidates?.[0]?.content?.parts || [];
  const img = outParts.find((p) => p.inlineData?.data);
  if (!img) {
    const reason = outParts.map((p) => p.text).filter(Boolean).join(" ") || res.candidates?.[0]?.finishReason;
    throw new Error(`The image model did not return an image${reason ? `: ${reason}` : ""}`);
  }
  return {
    mimeType: img.inlineData.mimeType || "image/png",
    data: img.inlineData.data,
    text: outParts.map((p) => p.text).filter(Boolean).join(" "),
  };
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new GeminiTimeout(`Gemini timed out after ${Math.round(ms / 1000)}s`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}
