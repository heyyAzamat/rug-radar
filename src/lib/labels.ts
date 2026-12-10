import type { Candle } from "./coingecko";
import { METHOD } from "./methodology";

export type Label = "alive" | "dead" | "censored";

/**
 * Is the pool still trading T hours after launch?
 * Uses hourly candles (oldest-first). A candle belongs to the window if its hour starts in [t0+T, t0+T+W).
 * Censored when the window hasn't fully elapsed by `observedUntil` (unix s).
 */
export function labelAt(
  hourly: Candle[],
  createdAt: number,
  horizonHours: number,
  observedUntil: number,
  m: Pick<typeof METHOD, "minVolumeUsd" | "windowHours" | "minCloseVsPeak"> = METHOD,
): Label {
  const start = createdAt + horizonHours * 3600;
  const end = start + m.windowHours * 3600;
  if (observedUntil < end) return "censored";
  let peak = 0;
  let vol = 0;
  let lastClose: number | null = null;
  for (const c of hourly) {
    const [ts, , , , close, v] = c;
    if (ts < start) {
      // A candle straddling the start counts toward the peak only.
      if (close > peak) peak = close;
    } else if (ts < end) {
      vol += v;
      lastClose = close;
    }
  }
  if (vol < m.minVolumeUsd || lastClose === null) return "dead";
  if (peak > 0 && lastClose < peak * m.minCloseVsPeak) return "dead";
  return "alive";
}

/** Wilson score interval for a proportion. */
export function wilson(k: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 0];
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const r = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - r) / d), Math.min(1, (c + r) / d)];
}
