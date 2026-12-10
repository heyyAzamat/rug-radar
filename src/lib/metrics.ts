/** Evaluation metrics. `y` = 1 for the positive class (dead), `p` = predicted P(positive). */

export function rocAuc(y: number[], p: number[]): number {
  // Mann–Whitney U with average ranks for ties.
  const idx = p.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const ranks = new Array(p.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const r = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[idx[k][1]] = r;
    i = j + 1;
  }
  let pos = 0, sum = 0;
  for (let i = 0; i < y.length; i++) if (y[i] === 1) { pos++; sum += ranks[i]; }
  const neg = y.length - pos;
  if (!pos || !neg) return NaN;
  return (sum - (pos * (pos + 1)) / 2) / (pos * neg);
}

/** Average precision (area under the precision–recall curve) for class `cls`. */
export function averagePrecision(y: number[], p: number[], cls: 0 | 1 = 1): number {
  const s = cls === 1 ? p : p.map((v) => 1 - v);
  const t = cls === 1 ? y : y.map((v) => 1 - v);
  const order = s.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0]);
  const P = t.reduce((a, b) => a + b, 0);
  if (!P) return NaN;
  let tp = 0, ap = 0;
  order.forEach(([, i], k) => {
    if (t[i] === 1) { tp++; ap += tp / (k + 1); }
  });
  return ap / P;
}

export const brier = (y: number[], p: number[]) => y.reduce((s, v, i) => s + (p[i] - v) ** 2, 0) / y.length;

export function confusionAt(y: number[], p: number[], thr: number) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (let i = 0; i < y.length; i++) {
    const pred = p[i] >= thr ? 1 : 0;
    if (pred && y[i]) tp++; else if (pred) fp++; else if (y[i]) fn++; else tn++;
  }
  return {
    threshold: thr,
    tp, fp, tn, fn,
    precision: tp + fp ? tp / (tp + fp) : NaN,
    recall: tp + fn ? tp / (tp + fn) : NaN,
    /** Precision/recall for the "survivor" class (pred < thr). */
    survivorPrecision: tn + fn ? tn / (tn + fn) : NaN,
    survivorRecall: tn + fp ? tn / (tn + fp) : NaN,
  };
}

/** Reliability diagram: equal-count bins of predictions vs observed rate. */
export function calibration(y: number[], p: number[], bins = 10) {
  const order = p.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const out: { predicted: number; observed: number; n: number }[] = [];
  for (let b = 0; b < bins; b++) {
    const slice = order.slice(Math.floor((b * order.length) / bins), Math.floor(((b + 1) * order.length) / bins));
    if (!slice.length) continue;
    out.push({
      predicted: slice.reduce((s, [v]) => s + v, 0) / slice.length,
      observed: slice.reduce((s, [, i]) => s + y[i], 0) / slice.length,
      n: slice.length,
    });
  }
  return out;
}

export function bootstrapCi(
  y: number[],
  p: number[],
  stat: (y: number[], p: number[]) => number,
  iters = 300,
  seed = 7,
): [number, number] {
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const vals: number[] = [];
  for (let k = 0; k < iters; k++) {
    const yy: number[] = [], pp: number[] = [];
    for (let i = 0; i < y.length; i++) {
      const j = Math.floor(rnd() * y.length);
      yy.push(y[j]); pp.push(p[j]);
    }
    const v = stat(yy, pp);
    if (Number.isFinite(v)) vals.push(v);
  }
  vals.sort((a, b) => a - b);
  return [vals[Math.floor(vals.length * 0.025)], vals[Math.floor(vals.length * 0.975)]];
}

/** ROC curve points (downsampled) for plotting. */
export function rocCurve(y: number[], p: number[], points = 50) {
  const order = p.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0]);
  const P = y.reduce((a, b) => a + b, 0), N = y.length - P;
  const pts: { fpr: number; tpr: number }[] = [{ fpr: 0, tpr: 0 }];
  let tp = 0, fp = 0;
  const step = Math.max(1, Math.floor(order.length / points));
  order.forEach(([, i], k) => {
    if (y[i]) tp++; else fp++;
    if (k % step === 0 || k === order.length - 1) pts.push({ fpr: fp / N, tpr: tp / P });
  });
  return pts;
}
