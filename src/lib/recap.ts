/**
 * Daily recap of yesterday's Solana launches, built from ~45 CoinGecko calls.
 * The cohort = pools launched 48–72 h before the recap was generated. Their "last 24 h" volume then covers
 * only their second/third day, so "still trading" never counts the launch-day burst.
 */
import { createClient, includedMap, num, relId, type CgClient, type PoolList, type TokenResource } from "./coingecko";
import { dexFamily, METHOD } from "./methodology";

export type RecapToken = {
  symbol: string;
  name: string;
  mint: string | null;
  pool: string;
  dex: string;
  volume24hUsd: number;
  priceChange24hPct: number | null;
  fdvUsd: number | null;
  createdAt: string | null;
};

export type Recap = {
  generatedAt: string;
  date: string; // YYYY-MM-DD of generation (UTC)
  window: { from: string; to: string };
  launches: number;
  stillTrading: number;
  stillTradingShare: number;
  dexMix: { family: string; share: number }[];
  breakouts: RecapToken[]; // the cohort's launches with the most volume in the last 24 h that didn't collapse
  rugs: RecapToken[]; // yesterday's high-volume launches whose price fell 90%+ on the day
  freshest: RecapToken[]; // today's (0–24 h) biggest launches
  trending: RecapToken[];
  solPriceUsd: number | null;
  headline: string;
  paragraphs: string[];
};

const megafilter = (cg: CgClient, q: Record<string, string | number>) =>
  cg.get<PoolList>("/onchain/pools/megafilter", { networks: "solana", sort: "pool_created_at_desc", ...q });

async function count(cg: CgClient, q: Record<string, string | number>): Promise<number> {
  let lo = 0;
  let hi = 4000;
  let last = 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const r = await megafilter(cg, { ...q, page: mid });
    if (r.data.length) {
      lo = mid;
      last = r.data.length;
    } else hi = mid - 1;
  }
  if (!lo) return 0;
  if (!last) last = (await megafilter(cg, { ...q, page: lo })).data.length;
  return (lo - 1) * 20 + last;
}

/** One entry per token: keeps the first (= highest-volume, lists are sorted) pool of each mint. */
export function uniqByToken<T extends { mint: string | null; pool: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((t) => {
    const k = t.mint ?? t.pool;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function toTokens(r: PoolList, n = 5): RecapToken[] {
  const inc = includedMap(r.included);
  return uniqByToken(r.data.map((p) => {
    const base = inc.get(relId(p.relationships?.base_token) ?? "") as TokenResource | undefined;
    return {
      symbol: base?.attributes.symbol ?? p.attributes.name.split(" / ")[0],
      name: base?.attributes.name ?? p.attributes.name,
      mint: base?.attributes.address ?? relId(p.relationships?.base_token)?.replace(/^solana_/, "") ?? null,
      pool: p.attributes.address,
      dex: dexFamily(relId(p.relationships?.dex)),
      volume24hUsd: num(p.attributes.volume_usd?.h24) ?? 0,
      priceChange24hPct: num(p.attributes.price_change_percentage?.h24),
      fdvUsd: num(p.attributes.fdv_usd),
      createdAt: p.attributes.pool_created_at,
    };
  })).slice(0, n);
}

const usd = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(0)}k` : `$${v.toFixed(0)}`);

export async function buildRecap(cg: CgClient = createClient({ rpm: 400 })): Promise<Recap> {
  const now = new Date();
  const yesterday = { pool_created_hour_min: 48, pool_created_hour_max: 72 };
  const [launches, stillTrading, breakoutsR, freshR, trendingR, sol, ...samples] = await Promise.all([
    count(cg, yesterday),
    count(cg, { ...yesterday, h24_volume_usd_min: METHOD.minVolumeUsd }),
    megafilter(cg, { ...yesterday, sort: "h24_volume_usd_desc", include: "base_token,dex" }),
    megafilter(cg, { pool_created_hour_min: 0, pool_created_hour_max: 24, sort: "h24_volume_usd_desc", include: "base_token,dex" }),
    cg.get<PoolList>("/onchain/networks/solana/trending_pools", { include: "base_token,dex", duration: "24h" }),
    cg.get<{ solana?: { usd: number } }>("/simple/price", { ids: "solana", vs_currencies: "usd" }).catch(() => ({}) as { solana?: { usd: number } }),
    // Dex mix from 6 evenly spaced pages of yesterday's launches.
    ...[0.05, 0.2, 0.35, 0.5, 0.65, 0.8].map((f) => megafilter(cg, { ...yesterday, page: Math.max(1, Math.round(f * 2600)), include: "dex" })),
  ]);
  const fam: Record<string, number> = {};
  let sampled = 0;
  for (const s of samples as PoolList[]) {
    for (const p of s.data) {
      const f = dexFamily(relId(p.relationships?.dex));
      fam[f] = (fam[f] ?? 0) + 1;
      sampled++;
    }
  }
  const dexMix = Object.entries(fam)
    .map(([family, n]) => ({ family, share: n / Math.max(1, sampled) }))
    .sort((a, b) => b.share - a.share);
  const byVolume = toTokens(breakoutsR, 20);
  const collapsed = (t: RecapToken) => t.priceChange24hPct !== null && t.priceChange24hPct <= -90;
  const breakouts = byVolume.filter((t) => !collapsed(t)).slice(0, 5);
  const rugs = byVolume.filter(collapsed).slice(0, 3);
  const freshest = toTokens(freshR);
  const trending = toTokens(trendingR);
  const share = launches ? stillTrading / launches : 0;
  const from = new Date(now.getTime() - 72 * 3600e3).toISOString();
  const to = new Date(now.getTime() - 48 * 3600e3).toISOString();
  const top = breakouts[0];
  const headline = `${launches.toLocaleString("en-US")} Solana tokens launched in one day. Two days later, ${(100 - share * 100).toFixed(1)}% have stopped trading.`;
  const paragraphs = [
    `Between ${fmtUtc(from)} and ${fmtUtc(to)}, ${launches.toLocaleString("en-US")} new Solana pools were created — about ${Math.round(launches / 24).toLocaleString("en-US")} an hour. ${dexMix[0] ? `${dexMix[0].family} carried ${Math.round(dexMix[0].share * 100)}% of them.` : ""}`,
    `Two days on, only ${stillTrading.toLocaleString("en-US")} of them (${(share * 100).toFixed(1)}%) still traded at least ${usd(METHOD.minVolumeUsd)} in the last 24 hours. The rest went quiet.`,
    top
      ? `The breakout: $${top.symbol}, with ${usd(top.volume24hUsd)} traded in the last 24 h${top.priceChange24hPct !== null ? ` (${fmtChange(top.priceChange24hPct)} on the day)` : ""}${breakouts[1] ? `, ahead of $${breakouts[1].symbol} (${usd(breakouts[1].volume24hUsd)})` : ""}.`
      : "",
    rugs[0]
      ? `Biggest crash: $${rugs[0].symbol} drew ${usd(rugs[0].volume24hUsd)} of trading and then fell ${Math.abs(rugs[0].priceChange24hPct ?? 0).toFixed(0)}% in a day${rugs.length > 1 ? ` — one of ${rugs.length} high-volume launches that lost 90%+` : ""}.`
      : "",
    freshest[0] ? `Today's biggest newcomer so far: $${freshest[0].symbol} with ${usd(freshest[0].volume24hUsd)} in volume.` : "",
    "Volume on brand-new tokens often includes bot and wash trading, so treat big numbers with care.",
    sol.solana?.usd ? `SOL trades at $${sol.solana.usd.toFixed(2)}.` : "",
  ].filter(Boolean);
  return {
    generatedAt: now.toISOString(),
    date: now.toISOString().slice(0, 10),
    window: { from, to },
    launches,
    stillTrading,
    stillTradingShare: share,
    dexMix,
    breakouts,
    rugs,
    freshest,
    trending,
    solPriceUsd: sol.solana?.usd ?? null,
    headline,
    paragraphs,
  };
}

/** +45% / −80% / "up 12×" for huge moves (a new token's first price is often a rounding artifact). */
export function fmtChange(pct: number): string {
  if (pct >= 900) {
    const x = pct / 100 + 1;
    return `up ${x >= 1000 ? `${Math.round(x / 1000).toLocaleString("en-US")}k` : Math.round(x)}×`;
  }
  return `${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(0)}%`;
}

const fmtUtc = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }) + " UTC";
