import survivalFile from "../../data/survival.json";
import launchesFile from "../../data/launches.json";
import retentionFile from "../../data/index-retention.json";
import metricsFile from "../../data/metrics.json";
import { HORIZON_LABEL, METHOD } from "./methodology";

type Cell = { n: number; alive: number; censored: number; share: number | null; ci: [number | null, number | null] };
type SurvivalRow = { horizonHours: number } & Record<string, Cell | number>;

export const survival = survivalFile as unknown as {
  builtAt: string;
  method: typeof METHOD;
  cohort: {
    pools: number;
    launchedFrom: string;
    launchedTo: string;
    observedUntil: string;
    families: Record<string, number>;
    noTradesAfterFirstHour: number;
    medianFirstHourVolumeUsd: number;
  };
  survival: SurvivalRow[];
};
export const launches = launchesFile as { builtAt: string; source: string; launches: { hour: string; pools: number }[] };
export const retention = retentionFile as { measuredAt: string; note: string; rows: { ageHours: number; pages: number; pools: number }[] };
export const metrics = metricsFile as any;

export const cell = (row: SurvivalRow, key: string) => row[key] as Cell | undefined;

/** Families with enough data to plot, biggest first (max 4 + "All"). */
export function plottedFamilies(): string[] {
  const first = survival.survival[0];
  return Object.entries(survival.cohort.families)
    .filter(([f]) => (cell(first, f)?.n ?? 0) >= METHOD.minSample)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([f]) => f);
}

export function survivalChartData(keys: string[]) {
  return survival.survival
    .map((r) => {
      const row: Record<string, unknown> = { label: HORIZON_LABEL[r.horizonHours] ?? `${r.horizonHours}h`, hours: r.horizonHours };
      let any = false;
      for (const k of keys) {
        const c = cell(r, k);
        const ok = c && c.n >= METHOD.minSample && c.share !== null;
        row[k] = ok ? c!.share : null;
        if (ok) {
          any = true;
          row[`${k}__meta`] = { n: c!.n, ci: c!.ci };
        }
      }
      return any ? row : null;
    })
    .filter(Boolean) as any[];
}

/** Longest horizon with enough labelled pools overall. */
export function longestHorizon() {
  const rows = survival.survival.filter((r) => (cell(r, "All")?.n ?? 0) >= METHOD.minSample);
  return rows.at(-1) ?? null;
}

export function at(hours: number, key = "All") {
  const r = survival.survival.find((x) => x.horizonHours === hours);
  return r ? cell(r, key) : undefined;
}

/** Average launches per hour, from hourly counts no older than 5 days when counted (GeckoTerminal starts pruning ~day 7). */
export function launchesPerHour() {
  const built = new Date(launches.builtAt).getTime();
  const fresh = launches.launches.filter((l) => built - new Date(l.hour).getTime() <= 120 * 3600e3);
  return fresh.length ? fresh.reduce((s, l) => s + l.pools, 0) / fresh.length : null;
}
