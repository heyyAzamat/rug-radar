/**
 * npm run evaluate — turns the cohort into everything the site shows:
 *   data/cohort.json.gz   compact, key-free copy of the cohort (committed, so anyone can re-run this)
 *   data/survival.json    share of launches still trading at each horizon, overall and by launchpad
 *   data/metrics.json     time-split evaluation of the risk model (AUC, PR, calibration, baselines)
 *   data/model.json       production model (refit on all labelled pools)
 *   data/launches.json    launches per hour (from megafilter bucket sizes)
 * Works without an API key from data/cohort.json.gz. If .cache/ exists (after `npm run collect`) it is repacked first.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Candle } from "../src/lib/coingecko";
import { computeFeatures, FEATURE_NAMES, toArray } from "../src/lib/features";
import { labelAt, wilson } from "../src/lib/labels";
import { averagePrecision, bootstrapCi, brier, calibration, confusionAt, rocAuc, rocCurve } from "../src/lib/metrics";
import { dexFamily, METHOD } from "../src/lib/methodology";
import { fitLogistic, predictRow, type Model } from "../src/lib/model";

const CACHE = ".cache";
const DATA = "data";
const PACK = join(DATA, "cohort.json.gz");

/** Compact pool record. Candles are [secondsSinceLaunch, open, high, low, close, volume]. */
type PackedPool = {
  a: string; // pool address
  m: string | null; // base mint
  s: string | null; // base symbol
  d: string | null; // dex id
  q: string | null; // quote mint
  t: number; // created (unix s)
  o: number; // observed until (unix s) = hourly OHLCV fetch time
  h: Candle[]; // hourly
  f: Candle[]; // 5-min, first 6 h
};
type Pack = { builtAt: string; buckets: Record<string, { pools: number }>; pools: PackedPool[] };

function rel(cs: Candle[], t0: number): Candle[] {
  return [...cs]
    .map((c) => c.map(Number) as Candle)
    .sort((a, b) => a[0] - b[0])
    .map(([ts, o, h, l, c, v]) => [ts - t0, +o.toPrecision(6), +h.toPrecision(6), +l.toPrecision(6), +c.toPrecision(6), Math.round(v * 100) / 100]);
}
const abs = (cs: Candle[], t0: number): Candle[] => cs.map(([ts, ...r]) => [ts + t0, ...r] as Candle);

function repack(): Pack | null {
  const cohortPath = join(CACHE, "cohort.json");
  if (!existsSync(cohortPath)) return null;
  const cohort = JSON.parse(readFileSync(cohortPath, "utf8"));
  const pools: PackedPool[] = [];
  let missing = 0;
  for (const p of Object.values<any>(cohort.pools)) {
    const hp = join(CACHE, "ohlcv-h", `${p.address}.json`);
    const mp = join(CACHE, "ohlcv-m5", `${p.address}.json`);
    if (!existsSync(hp) || !existsSync(mp)) { missing++; continue; }
    const h = JSON.parse(readFileSync(hp, "utf8"));
    const f = JSON.parse(readFileSync(mp, "utf8"));
    const t0 = Math.floor(Date.parse(p.createdAt) / 1000);
    pools.push({ a: p.address, m: p.baseMint, s: p.baseSymbol, d: p.dex, q: p.quoteMint, t: t0, o: Math.floor(Date.parse(h.fetchedAt) / 1000), h: rel(h.ohlcv, t0), f: rel(f.ohlcv, t0) });
  }
  const buckets = Object.fromEntries(Object.entries<any>(cohort.buckets).map(([k, v]) => [k, { pools: v.pools }]));
  const pack: Pack = { builtAt: new Date().toISOString(), buckets, pools };
  writeFileSync(PACK, gzipSync(JSON.stringify(pack)));
  console.log(`Packed ${pools.length} pools (${missing} without OHLCV yet) → ${PACK}`);
  return pack;
}

function load(): Pack {
  const fresh = repack();
  if (fresh) return fresh;
  if (!existsSync(PACK)) throw new Error("No data: run `npm run collect` (needs COINGECKO_API_KEY) or restore data/cohort.json.gz");
  return JSON.parse(gunzipSync(readFileSync(PACK)).toString());
}

const r4 = (v: number) => (Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 : null);

function main() {
  const pack = load();
  const pools = pack.pools.map((p) => ({ ...p, hourly: abs(p.h, p.t), m5: abs(p.f, p.t), fam: dexFamily(p.d) }));
  console.log(`Cohort: ${pools.length} pools, launched ${new Date(Math.min(...pools.map((p) => p.t)) * 1000).toISOString()} → ${new Date(Math.max(...pools.map((p) => p.t)) * 1000).toISOString()}`);

  // ---------- Survival ----------
  const families = [...new Set(pools.map((p) => p.fam))];
  const survival = METHOD.horizonsHours.map((H) => {
    const row: any = { horizonHours: H };
    const groups: Record<string, typeof pools> = { All: pools };
    for (const fam of families) groups[fam] = pools.filter((p) => p.fam === fam);
    for (const [g, ps] of Object.entries(groups)) {
      let alive = 0, n = 0, censored = 0;
      for (const p of ps) {
        const l = labelAt(p.hourly, p.t, H, p.o);
        if (l === "censored") censored++;
        else { n++; if (l === "alive") alive++; }
      }
      const [lo, hi] = wilson(alive, n);
      row[g] = { n, alive, censored, share: n ? r4(alive / n) : null, ci: [r4(lo), r4(hi)] };
    }
    return row;
  });
  const familyCounts = Object.fromEntries(families.map((f) => [f, pools.filter((p) => p.fam === f).length]));
  // "Never really traded": under the volume threshold even in the first hour.
  const firstHourVol = pools.map((p) => p.m5.filter((c) => c[0] < p.t + 3600).reduce((s, c) => s + c[5], 0));
  const noTradeAfter1h = pools.filter((p) => !p.hourly.some((c) => c[0] >= p.t + 3600 && c[5] > 0)).length;
  writeFileSync(
    join(DATA, "survival.json"),
    JSON.stringify(
      {
        builtAt: new Date().toISOString(),
        method: METHOD,
        cohort: {
          pools: pools.length,
          launchedFrom: new Date(Math.min(...pools.map((p) => p.t)) * 1000).toISOString(),
          launchedTo: new Date(Math.max(...pools.map((p) => p.t)) * 1000).toISOString(),
          observedUntil: new Date(Math.max(...pools.map((p) => p.o)) * 1000).toISOString(),
          families: familyCounts,
          noTradesAfterFirstHour: noTradeAfter1h,
          medianFirstHourVolumeUsd: [...firstHourVol].sort((a, b) => a - b)[Math.floor(firstHourVol.length / 2)],
        },
        survival,
      },
      null,
      2,
    ),
  );
  console.table(survival.map((r) => ({ H: r.horizonHours, n: r.All.n, alive: r.All.share, censored: r.All.censored })));

  // ---------- Launch volume ----------
  const launches = Object.entries(pack.buckets).map(([hour, v]) => ({ hour, pools: v.pools })).sort((a, b) => a.hour.localeCompare(b.hour));
  writeFileSync(join(DATA, "launches.json"), JSON.stringify({ builtAt: new Date().toISOString(), source: "CoinGecko onchain megafilter, pools per 1-hour launch window (Solana)", launches }, null, 2));

  // ---------- Risk model ----------
  const featRows = pools.map((p) => ({ p, x: toArray(computeFeatures({ createdAt: p.t, dex: p.d, quoteMint: p.q, m5: p.m5 })) }));
  const results: any[] = [];
  const models: Record<string, Model> = {};
  for (const H of METHOD.modelHorizonsHours) {
    const rows = featRows
      .map((r) => ({ ...r, label: labelAt(r.p.hourly, r.p.t, H, r.p.o) }))
      .filter((r) => r.label !== "censored")
      .sort((a, b) => a.p.t - b.p.t);
    if (rows.length < 300) {
      results.push({ horizonHours: H, status: "not enough labelled pools yet", labelled: rows.length });
      continue;
    }
    const cut = Math.floor(rows.length * METHOD.trainShare);
    const testStart = rows[cut].p.t;
    // Embargo: a training pool's label window must end before the first test launch.
    const labelEnd = (t: number) => t + (H + METHOD.windowHours) * 3600;
    const train = rows.slice(0, cut).filter((r) => labelEnd(r.p.t) <= testStart);
    const test = rows.slice(cut);
    const yTr: number[] = train.map((r) => (r.label === "dead" ? 1 : 0));
    const yTe: number[] = test.map((r) => (r.label === "dead" ? 1 : 0));
    if (train.length < 200 || new Set(yTr).size < 2 || new Set(yTe).size < 2) {
      results.push({ horizonHours: H, status: "not enough data after time split + embargo", labelled: rows.length, train: train.length, test: test.length });
      continue;
    }
    const m = fitLogistic(train.map((r) => r.x), yTr, { horizonHours: H });
    const pTe = test.map((r) => predictRow(m, r.x));
    const baseRate = yTr.reduce((a, b) => a + b, 0) / yTr.length;
    const volIdx = FEATURE_NAMES.indexOf("log_volume");
    const volScore = test.map((r) => -r.x[volIdx]); // less early volume → more likely dead
    const auc = rocAuc(yTe, pTe);
    results.push({
      horizonHours: H,
      status: "ok",
      labelled: rows.length,
      train: { n: train.length, deadRate: r4(baseRate), from: new Date(train[0].p.t * 1000).toISOString(), to: new Date(train.at(-1)!.p.t * 1000).toISOString(), embargoDropped: cut - train.length },
      test: { n: test.length, deadRate: r4(yTe.reduce((a, b) => a + b, 0) / yTe.length), from: new Date(test[0].p.t * 1000).toISOString(), to: new Date(test.at(-1)!.p.t * 1000).toISOString() },
      rocAuc: r4(auc),
      rocAucCi: bootstrapCi(yTe, pTe, rocAuc).map(r4),
      prAucDead: r4(averagePrecision(yTe, pTe, 1)),
      prAucSurvivor: r4(averagePrecision(yTe, pTe, 0)),
      survivorBaseRate: r4(1 - yTe.reduce((a, b) => a + b, 0) / yTe.length),
      brier: r4(brier(yTe, pTe)),
      brierBaseline: r4(brier(yTe, yTe.map(() => baseRate))),
      baselines: {
        baseRateAuc: 0.5,
        firstHourVolumeAuc: r4(rocAuc(yTe, volScore)),
      },
      thresholds: [0.5, 0.8, 0.9, 0.95].map((t) => {
        const c = confusionAt(yTe, pTe, t);
        return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, typeof v === "number" && !Number.isInteger(v) ? r4(v) : v]));
      }),
      calibration: calibration(yTe, pTe, 10).map((b) => ({ predicted: r4(b.predicted), observed: r4(b.observed), n: b.n })),
      roc: rocCurve(yTe, pTe, 60).map((p) => ({ fpr: r4(p.fpr), tpr: r4(p.tpr) })),
      weights: Object.fromEntries(FEATURE_NAMES.map((f, j) => [f, r4(m.weights[j])])),
    });
    // Production model: refit on every labelled pool.
    models[H] = fitLogistic(rows.map((r) => r.x), rows.map((r) => (r.label === "dead" ? 1 : 0)), { horizonHours: H });
    console.log(`H=${H}h  labelled=${rows.length} train=${train.length} test=${test.length}  AUC=${auc.toFixed(3)}  vol-only AUC=${rocAuc(yTe, volScore).toFixed(3)}  dead rate=${baseRate.toFixed(3)}`);
  }
  writeFileSync(join(DATA, "metrics.json"), JSON.stringify({ builtAt: new Date().toISOString(), method: METHOD, features: FEATURE_NAMES, results }, null, 2));
  writeFileSync(join(DATA, "model.json"), JSON.stringify({ builtAt: new Date().toISOString(), models }, null, 2));
  console.log("Wrote data/survival.json, data/metrics.json, data/model.json, data/launches.json");
  updateReadme(pools.length, survival, results);
}

/** Keep the README's results block in sync with the data (between RESULTS markers). */
function updateReadme(n: number, survival: any[], results: any[]) {
  const pct = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(d)}%`);
  const at = (h: number) => survival.find((r) => r.horizonHours === h)?.All;
  const lines = ["## Results (from `data/`, regenerated by `npm run evaluate`)", "", `Sample: **${n.toLocaleString("en-US")}** randomly sampled Solana launches.`, "", "| After | Still trading | 95% CI | Labelled tokens |", "|---|---|---|---|"];
  for (const h of [1, 6, 24, 72, 168]) {
    const c = at(h);
    if (c && c.n >= METHOD.minSample) lines.push(`| ${h < 24 ? `${h} h` : `${h / 24} d`} | ${pct(c.share, 2)} | ${pct(c.ci[0], 2)} – ${pct(c.ci[1], 2)} | ${c.n.toLocaleString("en-US")} |`);
  }
  const ok = results.filter((r) => r.status === "ok");
  if (ok.length) {
    lines.push("", "Risk model, time-split test on later launches (first-hour features only):", "", "| Predicts dead after | Test tokens | Dead in test | ROC-AUC (95% CI) | First-hour volume alone | Brier (base rate) |", "|---|---|---|---|---|---|");
    for (const r of ok) lines.push(`| ${r.horizonHours < 24 ? `${r.horizonHours} h` : `${r.horizonHours / 24} d`} | ${r.test.n.toLocaleString("en-US")} | ${pct(r.test.deadRate)} | ${r.rocAuc.toFixed(3)} (${r.rocAucCi[0]?.toFixed(3)}–${r.rocAucCi[1]?.toFixed(3)}) | ${r.baselines.firstHourVolumeAuc.toFixed(3)} | ${r.brier.toFixed(4)} (${r.brierBaseline.toFixed(4)}) |`);
  } else lines.push("", "_Risk model: not enough labelled tokens yet for a time-split test._");
  const path = "README.md";
  if (!existsSync(path)) return;
  const md = readFileSync(path, "utf8");
  const a = md.indexOf("<!-- RESULTS:START -->");
  const b = md.indexOf("<!-- RESULTS:END -->");
  if (a < 0 || b < 0) return;
  writeFileSync(path, md.slice(0, a) + "<!-- RESULTS:START -->\n" + lines.join("\n") + "\n" + md.slice(b));
}

main();
