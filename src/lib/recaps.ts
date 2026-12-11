import "server-only";
import { cacheLife } from "next/cache";
import stored from "../../data/recaps.json";
import { buildRecap, uniqByToken, type Recap } from "./recap";

export const storedRecaps = (stored as { recaps: Recap[] }).recaps.map((r) => ({
  ...r,
  breakouts: uniqByToken(r.breakouts),
  rugs: uniqByToken(r.rugs ?? []),
  freshest: uniqByToken(r.freshest ?? []),
  trending: uniqByToken(r.trending),
}));

/** Live recap (cached for hours) when an API key is configured; otherwise the latest stored one. */
export async function latestRecap(): Promise<{ recap: Recap | null; live: boolean }> {
  "use cache";
  cacheLife("hours");
  if (process.env.COINGECKO_API_KEY) {
    try {
      return { recap: await buildRecap(), live: true };
    } catch {
      // fall through to stored data
    }
  }
  return { recap: storedRecaps[0] ?? null, live: false };
}

export function recapByDate(date: string): Recap | null {
  return storedRecaps.find((r) => r.date === date) ?? null;
}
