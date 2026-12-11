// StyleSync's own learning model: a per-user logistic regression over explainable outfit features.
// It starts from the rule-based engine (prior weights) and adapts online from likes, dislikes,
// saves and "wore it" events using SGD with L2 regularisation back towards the prior.

import { BASE_WEIGHTS, FEATURE_LABELS } from "./features.js";

const CORE = Object.keys(BASE_WEIGHTS);
const SCALE = 10;

export const PRIOR_WEIGHTS = FEATURE_LABELS.map(([key]) => (CORE.includes(key) ? BASE_WEIGHTS[key] * SCALE : 0));
export const PRIOR_BIAS = -6.2;

const SIGNALS = {
  like: { y: 1, weight: 1 },
  save: { y: 1, weight: 0.8 },
  wear: { y: 1, weight: 1.2 },
  dislike: { y: 0, weight: 1 },
};

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

export function emptyTaste() {
  return { weights: [...PRIOR_WEIGHTS], bias: PRIOR_BIAS, samples: 0, counts: { like: 0, save: 0, wear: 0, dislike: 0 }, history: [] };
}

export function normaliseTaste(taste) {
  if (!taste?.weights || taste.weights.length !== PRIOR_WEIGHTS.length) return emptyTaste();
  return taste;
}

export function predict(taste, vector) {
  const t = normaliseTaste(taste);
  const z = t.weights.reduce((acc, w, i) => acc + w * vector[i], t.bias);
  return sigmoid(z);
}

export function trainStep(taste, vector, signal) {
  const s = SIGNALS[signal];
  if (!s) throw new Error(`Unknown feedback signal: ${signal}`);
  const t = structuredClone(normaliseTaste(taste));
  const p = predict(t, vector);
  const err = s.y - p;
  const lambda = 0.02;
  t.weights = t.weights.map((w, i) => {
    const lr = (i < CORE.length ? 0.15 : 0.6) * s.weight;
    return w + lr * (err * vector[i] - lambda * (w - PRIOR_WEIGHTS[i]));
  });
  t.bias += 0.05 * s.weight * err;
  t.samples += 1;
  t.counts = { ...t.counts, [signal]: (t.counts?.[signal] || 0) + 1 };
  t.history = [...(t.history || []), { at: new Date().toISOString(), signal, before: Math.round(p * 100) }].slice(-40);
  return { taste: t, before: p, after: predict(t, vector) };
}

/** Human-readable summary of what the model has learned. */
export function explainTaste(taste) {
  const t = normaliseTaste(taste);
  const learned = FEATURE_LABELS.map(([key, label], i) => ({
    key,
    label,
    weight: Math.round(t.weights[i] * 100) / 100,
    delta: Math.round((t.weights[i] - PRIOR_WEIGHTS[i]) * 100) / 100,
    core: CORE.includes(key),
  }));
  const prefs = learned.filter((l) => !l.core);
  return {
    samples: t.samples,
    counts: t.counts,
    likes: prefs.filter((l) => l.delta > 0.15).sort((a, b) => b.delta - a.delta).slice(0, 4),
    avoids: prefs.filter((l) => l.delta < -0.15).sort((a, b) => a.delta - b.delta).slice(0, 4),
    weights: learned,
    history: (t.history || []).slice(-10).reverse(),
  };
}
