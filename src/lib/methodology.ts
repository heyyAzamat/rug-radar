/**
 * Every threshold used to label a pool "alive" or "dead" lives here and is printed on the
 * Methodology page. Change a value, re-run `npm run evaluate`, and every number on the site follows.
 */
export const METHOD = {
  /** A pool is "still trading" at time T if, in the window [T, T + windowHours), it has at least this much USD volume… */
  minVolumeUsd: 100,
  windowHours: 24,
  /** …and its last close in that window is at least this fraction of the highest close before T (not dumped to dust). */
  minCloseVsPeak: 0.1,
  /** Horizons (hours after launch) at which survival is reported. */
  horizonsHours: [1, 2, 3, 6, 12, 24, 48, 72, 96, 120, 144, 168],
  /** Horizons (hours) the risk model is trained for. The site uses the longest one whose test set has ≥ minTestSurvivors survivors. */
  modelHorizonsHours: [6, 24, 72, 168],
  minTestSurvivors: 30,
  /** Features use only the first `featureWindowMinutes` of a pool's life (no look-ahead). */
  featureWindowMinutes: 60,
  /** Time split: earliest share of launches train the model, the rest test it. */
  trainShare: 0.7,
  /** Minimum labelled pools for a horizon/DEX to be shown. */
  minSample: 30,
} as const;

export type Method = typeof METHOD;

export const HORIZON_LABEL: Record<number, string> = {
  1: "1 hour",
  2: "2 hours",
  3: "3 hours",
  6: "6 hours",
  12: "12 hours",
  24: "1 day",
  48: "2 days",
  72: "3 days",
  96: "4 days",
  120: "5 days",
  144: "6 days",
  168: "7 days",
};

/** DEX ids grouped into launchpad families shown to users. */
export function dexFamily(dex: string | null): string {
  if (!dex) return "Other";
  const d = dex.toLowerCase();
  if (d === "pump-fun") return "pump.fun (bonding curve)";
  if (d === "pumpswap") return "PumpSwap";
  if (d.includes("raydium-launchlab") || d.includes("launchlab") || d.includes("bonk")) return "LaunchLab / letsbonk";
  if (d.includes("raydium")) return "Raydium";
  if (d.includes("meteora")) return "Meteora";
  if (d.includes("orca")) return "Orca";
  return "Other";
}
