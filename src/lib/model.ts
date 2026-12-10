import { FEATURE_NAMES, type FeatureName, type FeatureVector, toArray } from "./features";

/** L2-regularised logistic regression on standardised features. Predicts P(dead). */
export type Model = {
  kind: "logistic";
  horizonHours: number;
  features: readonly FeatureName[];
  mean: number[];
  std: number[];
  weights: number[];
  bias: number;
  l2: number;
  trainedOn: number;
  trainedAt: string;
};

const sigmoid = (z: number) => 1 / (1 + Math.exp(-Math.max(-35, Math.min(35, z))));

export function fitLogistic(
  X: number[][],
  y: number[],
  opts: { l2?: number; epochs?: number; lr?: number; horizonHours: number },
): Model {
  const n = X.length;
  const d = X[0].length;
  const mean = new Array(d).fill(0);
  const std = new Array(d).fill(0);
  for (const r of X) r.forEach((v, j) => (mean[j] += v / n));
  for (const r of X) r.forEach((v, j) => (std[j] += (v - mean[j]) ** 2 / n));
  for (let j = 0; j < d; j++) std[j] = Math.sqrt(std[j]) || 1;
  const Z = X.map((r) => r.map((v, j) => (v - mean[j]) / std[j]));

  const l2 = opts.l2 ?? 1e-3;
  const lr = opts.lr ?? 0.5;
  const epochs = opts.epochs ?? 400;
  const w = new Array(d).fill(0);
  const p0 = Math.min(0.999, Math.max(0.001, y.reduce((s, v) => s + v, 0) / n));
  let b = Math.log(p0 / (1 - p0));
  // Full-batch gradient descent with Adam: deterministic and fast enough for ~10k rows.
  const mw = new Array(d).fill(0), vw = new Array(d).fill(0);
  let mb = 0, vb = 0;
  const b1 = 0.9, b2 = 0.999, eps = 1e-8;
  for (let t = 1; t <= epochs; t++) {
    const gw = new Array(d).fill(0);
    let gb = 0;
    for (let i = 0; i < n; i++) {
      const zi = Z[i];
      let s = b;
      for (let j = 0; j < d; j++) s += w[j] * zi[j];
      const e = sigmoid(s) - y[i];
      gb += e / n;
      for (let j = 0; j < d; j++) gw[j] += (e * zi[j]) / n;
    }
    for (let j = 0; j < d; j++) {
      const g = gw[j] + l2 * w[j];
      mw[j] = b1 * mw[j] + (1 - b1) * g;
      vw[j] = b2 * vw[j] + (1 - b2) * g * g;
      w[j] -= (lr * 0.1 * (mw[j] / (1 - b1 ** t))) / (Math.sqrt(vw[j] / (1 - b2 ** t)) + eps);
    }
    mb = b1 * mb + (1 - b1) * gb;
    vb = b2 * vb + (1 - b2) * gb * gb;
    b -= (lr * 0.1 * (mb / (1 - b1 ** t))) / (Math.sqrt(vb / (1 - b2 ** t)) + eps);
  }
  return {
    kind: "logistic",
    horizonHours: opts.horizonHours,
    features: FEATURE_NAMES,
    mean,
    std,
    weights: w,
    bias: b,
    l2,
    trainedOn: n,
    trainedAt: new Date().toISOString(),
  };
}

export function predictRow(m: Model, x: number[]): number {
  let s = m.bias;
  for (let j = 0; j < x.length; j++) s += (m.weights[j] * (x[j] - m.mean[j])) / m.std[j];
  return sigmoid(s);
}

export const predict = (m: Model, f: FeatureVector) => predictRow(m, toArray(f));

/** Per-feature push toward "dead" (+) or "alive" (−), in log-odds, for plain-language reasons. */
export function contributions(m: Model, f: FeatureVector) {
  const x = toArray(f);
  return m.features
    .map((name, j) => ({ name, value: x[j], logit: (m.weights[j] * (x[j] - m.mean[j])) / m.std[j] }))
    .sort((a, b) => Math.abs(b.logit) - Math.abs(a.logit));
}
