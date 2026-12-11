import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { includedMap, num, parseOhlcv, relId, stripNet, type Candle, type OhlcvResponse, type PoolList, type TokenInfo } from "../src/lib/coingecko";
import { computeFeatures, FEATURE_NAMES, SOL_MINT } from "../src/lib/features";
import { labelAt, wilson } from "../src/lib/labels";
import { averagePrecision, brier, calibration, confusionAt, rocAuc } from "../src/lib/metrics";
import { dexFamily, METHOD } from "../src/lib/methodology";
import { contributions, fitLogistic, predictRow } from "../src/lib/model";

const fx = (n: string) => JSON.parse(readFileSync(`tests/fixtures/${n}`, "utf8"));
const H = 3600;
const T0 = 1_796_000_000;
const c = (offsetH: number, close: number, vol: number): Candle => [T0 + offsetH * H, close, close, close, close, vol];

describe("CoinGecko parsing (real fixtures)", () => {
  it("parses OHLCV oldest-first with numeric fields", () => {
    const list = parseOhlcv(fx("ohlcv-hour.json") as OhlcvResponse);
    expect(list.length).toBeGreaterThan(0);
    for (let i = 1; i < list.length; i++) expect(list[i][0]).toBeGreaterThan(list[i - 1][0]);
    for (const k of list) expect(k.every((v) => typeof v === "number" && Number.isFinite(v))).toBe(true);
  });

  it("resolves megafilter relationships to included tokens and dex", () => {
    const r = fx("megafilter.json") as PoolList;
    const inc = includedMap(r.included);
    for (const p of r.data) {
      expect(p.attributes.pool_created_at).toMatch(/^\d{4}-\d\d-\d\dT/);
      const dex = inc.get(relId(p.relationships?.dex) ?? "");
      expect(dex?.type).toBe("dex");
      const base = inc.get(relId(p.relationships?.base_token) ?? "");
      expect(base?.type).toBe("token");
      expect(stripNet(relId(p.relationships?.base_token))).toBe((base as any).attributes.address);
    }
  });

  it("reads token-info risk fields", () => {
    const a = (fx("token-info-bonk.json") as TokenInfo).data.attributes;
    expect(a.mint_authority).toBe("no");
    expect(a.freeze_authority).toBe("no");
    expect(num(a.holders?.distribution_percentage?.top_10 as string)).toBeGreaterThan(0);
    expect(typeof a.gt_score).toBe("number");
  });

  it("num() handles strings, nulls and garbage", () => {
    expect(num("1.5")).toBe(1.5);
    expect(num(null)).toBeNull();
    expect(num("abc")).toBeNull();
  });
});

describe("labels", () => {
  const obs = T0 + 400 * H;
  it("alive when the window has enough volume and price holds", () => {
    expect(labelAt([c(0, 1, 500), c(30, 0.8, 200)], T0, 24, obs)).toBe("alive");
  });
  it("dead with no volume in the window", () => {
    expect(labelAt([c(0, 1, 5000)], T0, 24, obs)).toBe("dead");
  });
  it("dead when volume exists but price collapsed >90% from peak", () => {
    expect(labelAt([c(0, 1, 5000), c(30, 0.05, 1000)], T0, 24, obs)).toBe("dead");
  });
  it("dust volume under the threshold counts as dead", () => {
    expect(labelAt([c(0, 1, 5000), c(30, 1, METHOD.minVolumeUsd - 1)], T0, 24, obs)).toBe("dead");
  });
  it("censored when the window hasn't elapsed (no look into the future)", () => {
    expect(labelAt([c(0, 1, 500)], T0, 24, T0 + 30 * H)).toBe("censored");
  });
  it("Wilson interval brackets the proportion", () => {
    const [lo, hi] = wilson(5, 100);
    expect(lo).toBeLessThan(0.05);
    expect(hi).toBeGreaterThan(0.05);
    expect(wilson(0, 0)).toEqual([0, 0]);
  });
});

describe("features", () => {
  const m5 = (min: number, o: number, h: number, cl: number, v: number): Candle => [T0 + min * 60, o, h, Math.min(o, cl), cl, v];
  it("never uses candles after the feature window", () => {
    const base = [m5(0, 1, 2, 1.5, 100), m5(30, 1.5, 1.6, 1.2, 50)];
    const a = computeFeatures({ createdAt: T0, dex: "pump-fun", quoteMint: SOL_MINT, m5: base });
    const b = computeFeatures({ createdAt: T0, dex: "pump-fun", quoteMint: SOL_MINT, m5: [...base, m5(90, 1, 100, 99, 1e9)] });
    expect(b).toEqual(a);
  });
  it("computes sane values", () => {
    const f = computeFeatures({ createdAt: T0, dex: "pump-fun", quoteMint: SOL_MINT, m5: [m5(0, 1, 2, 1.5, 100), m5(50, 1.5, 1.6, 1.2, 100)] });
    expect(f.log_volume).toBeCloseTo(Math.log1p(200));
    expect(f.late_volume_share).toBeCloseTo(0.5);
    expect(f.close_vs_high).toBeCloseTo(0.6);
    expect(f.dex_pumpfun).toBe(1);
    expect(f.quote_sol).toBe(1);
    expect(Object.keys(f)).toEqual([...FEATURE_NAMES]);
  });
  it("handles a pool with no trades", () => {
    const f = computeFeatures({ createdAt: T0, dex: null, quoteMint: null, m5: [] });
    expect(f.log_volume).toBe(0);
    expect(Object.values(f).every(Number.isFinite)).toBe(true);
  });
  it("groups DEX ids into families", () => {
    expect(dexFamily("pump-fun")).toMatch(/pump\.fun/);
    expect(dexFamily("meteora-dbc")).toBe("Meteora");
    expect(dexFamily("raydium-clmm")).toBe("Raydium");
    expect(dexFamily(null)).toBe("Other");
  });
});

describe("metrics", () => {
  it("AUC is 1 for perfect ranking, 0.5 for constant, handles ties", () => {
    expect(rocAuc([0, 0, 1, 1], [0.1, 0.2, 0.8, 0.9])).toBe(1);
    expect(rocAuc([0, 1, 0, 1], [0.5, 0.5, 0.5, 0.5])).toBe(0.5);
    expect(rocAuc([1, 0], [0.2, 0.8])).toBe(0);
  });
  it("average precision and Brier", () => {
    expect(averagePrecision([1, 0, 1], [0.9, 0.5, 0.8])).toBe(1);
    expect(brier([1, 0], [1, 0])).toBe(0);
    expect(brier([1, 0], [0.5, 0.5])).toBe(0.25);
  });
  it("confusion counts", () => {
    const r = confusionAt([1, 1, 0, 0], [0.9, 0.4, 0.6, 0.1], 0.5);
    expect([r.tp, r.fn, r.fp, r.tn]).toEqual([1, 1, 1, 1]);
    expect(r.precision).toBe(0.5);
  });
  it("calibration bins cover all rows", () => {
    const y = Array.from({ length: 100 }, (_, i) => (i % 3 === 0 ? 1 : 0));
    const p = y.map((_, i) => i / 100);
    expect(calibration(y, p, 10).reduce((s, b) => s + b.n, 0)).toBe(100);
  });
});

describe("logistic model", () => {
  it("learns a separable signal and explains it", () => {
    const X: number[][] = [];
    const y: number[] = [];
    let s = 1;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 600; i++) {
      const a = rnd() * 4 - 2;
      X.push([a, rnd(), ...new Array(FEATURE_NAMES.length - 2).fill(0)]);
      y.push(a + (rnd() - 0.5) > 0 ? 1 : 0);
    }
    const m = fitLogistic(X, y, { horizonHours: 24 });
    const p = X.map((r) => predictRow(m, r));
    expect(rocAuc(y, p)).toBeGreaterThan(0.9);
    expect(m.weights[0]).toBeGreaterThan(Math.abs(m.weights[1]));
    const f = Object.fromEntries(FEATURE_NAMES.map((n, j) => [n, X[0][j]])) as any;
    expect(contributions(m, f)[0].name).toBe(FEATURE_NAMES[0]);
  });
});

describe("recap token lists", () => {
  it("keeps one (the first, highest-volume) pool per token", async () => {
    const { uniqByToken } = await import("../src/lib/recap");
    const rows = [
      { mint: "A", pool: "p1", v: 3 },
      { mint: "B", pool: "p2", v: 2 },
      { mint: "A", pool: "p3", v: 1 },
      { mint: null, pool: "p4", v: 0 },
    ];
    expect(uniqByToken(rows).map((r) => r.pool)).toEqual(["p1", "p2", "p4"]);
  });
});
