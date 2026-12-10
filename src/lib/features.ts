import type { Candle } from "./coingecko";
import { dexFamily, METHOD } from "./methodology";

/**
 * Early-life features, computed ONLY from the first `windowMin` minutes after launch (5-minute candles).
 * Nothing here may look past createdAt + windowMin — that is what makes the evaluation honest.
 */
export const FEATURE_NAMES = [
  "log_volume",
  "active_slots",
  "late_volume_share",
  "log_return",
  "log_max_gain",
  "close_vs_high",
  "last_trade_min",
  "biggest_slot_share",
  "dex_pumpfun",
  "dex_pumpswap",
  "dex_raydium",
  "dex_meteora",
  "dex_other",
  "quote_sol",
  "hour_sin",
  "hour_cos",
  "weekend",
] as const;
export type FeatureName = (typeof FEATURE_NAMES)[number];
export type FeatureVector = Record<FeatureName, number>;

export const FEATURE_LABEL: Record<FeatureName, string> = {
  log_volume: "Trading volume in the first hour",
  active_slots: "How many 5-minute slots had trades",
  late_volume_share: "Share of volume in the last 15 minutes",
  log_return: "Price change over the first hour",
  log_max_gain: "Biggest price spike",
  close_vs_high: "Price at 1 h vs its peak",
  last_trade_min: "Minute of the last trade",
  biggest_slot_share: "Volume concentrated in one 5-minute burst",
  dex_pumpfun: "Launched on pump.fun",
  dex_pumpswap: "Trading on PumpSwap",
  dex_raydium: "Trading on Raydium",
  dex_meteora: "Trading on Meteora",
  dex_other: "Other DEX",
  quote_sol: "Paired with SOL",
  hour_sin: "Launch time of day",
  hour_cos: "Launch time of day",
  weekend: "Launched on a weekend",
};

export const SOL_MINT = "So11111111111111111111111111111111111111112";

export type FeatureInput = {
  createdAt: number; // unix s
  dex: string | null;
  quoteMint: string | null;
  m5: Candle[]; // oldest-first 5-minute candles (may include pre-launch rounding slot)
};

export function computeFeatures(x: FeatureInput, windowMin: number = METHOD.featureWindowMinutes): FeatureVector {
  const end = x.createdAt + windowMin * 60;
  // A 5-min candle starting up to 5 minutes before createdAt still holds the first trades.
  const c = x.m5.filter((k) => k[0] >= x.createdAt - 300 && k[0] < end);
  const slots = Math.ceil(windowMin / 5);
  const vol = c.reduce((s, k) => s + k[5], 0);
  const lateStart = end - 15 * 60;
  const lateVol = c.filter((k) => k[0] >= lateStart).reduce((s, k) => s + k[5], 0);
  const firstOpen = c[0]?.[1] ?? 0;
  const lastClose = c.at(-1)?.[4] ?? 0;
  const maxHigh = c.reduce((m, k) => Math.max(m, k[2]), 0);
  const biggest = c.reduce((m, k) => Math.max(m, k[5]), 0);
  const lastTs = c.at(-1)?.[0] ?? x.createdAt;
  const fam = dexFamily(x.dex);
  const d = new Date(x.createdAt * 1000);
  const h = d.getUTCHours() + d.getUTCMinutes() / 60;
  const safeLog = (r: number) => (Number.isFinite(r) && r > 0 ? Math.log(r) : 0);
  const clip = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  return {
    log_volume: Math.log1p(vol),
    active_slots: Math.min(slots, c.filter((k) => k[5] > 0).length) / slots,
    late_volume_share: vol > 0 ? lateVol / vol : 0,
    log_return: clip(firstOpen > 0 ? safeLog(lastClose / firstOpen) : 0, -10, 10),
    log_max_gain: clip(firstOpen > 0 ? safeLog(maxHigh / firstOpen) : 0, 0, 10),
    close_vs_high: maxHigh > 0 ? clip(lastClose / maxHigh, 0, 1) : 0,
    last_trade_min: clip((lastTs - x.createdAt) / 60, 0, windowMin) / windowMin,
    biggest_slot_share: vol > 0 ? biggest / vol : 1,
    dex_pumpfun: fam.startsWith("pump.fun") ? 1 : 0,
    dex_pumpswap: fam === "PumpSwap" ? 1 : 0,
    dex_raydium: fam === "Raydium" || fam.startsWith("LaunchLab") ? 1 : 0,
    dex_meteora: fam === "Meteora" ? 1 : 0,
    dex_other: fam === "Other" || fam === "Orca" ? 1 : 0,
    quote_sol: x.quoteMint === SOL_MINT ? 1 : 0,
    hour_sin: Math.sin((2 * Math.PI * h) / 24),
    hour_cos: Math.cos((2 * Math.PI * h) / 24),
    weekend: d.getUTCDay() === 0 || d.getUTCDay() === 6 ? 1 : 0,
  };
}

export const toArray = (f: FeatureVector) => FEATURE_NAMES.map((n) => f[n]);
