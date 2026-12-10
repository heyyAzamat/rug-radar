import modelFile from "../../data/model.json";
import metricsFile from "../../data/metrics.json";
import { METHOD } from "./methodology";
import type { Model } from "./model";

type ModelFile = { builtAt: string; models: Record<string, Model> };
const mf = modelFile as unknown as ModelFile;

/** The production model shown on the site: the longest horizon that passed evaluation. */
export function primaryModel(): Model | null {
  const ok = (metricsFile as any).results
    .filter((r: any) => r.status === "ok" && r.test.n * (1 - r.test.deadRate) >= METHOD.minTestSurvivors)
    .map((r: any) => r.horizonHours as number);
  const hs = ok.filter((h: number) => mf.models[String(h)]).sort((a: number, b: number) => b - a);
  return hs.length ? mf.models[String(hs[0])] : null;
}

export function primaryMetrics() {
  const m = primaryModel();
  return m ? (metricsFile as any).results.find((r: any) => r.horizonHours === m.horizonHours) : null;
}
