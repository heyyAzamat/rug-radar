import "server-only";
import { cacheLife } from "next/cache";
import {
  CoinGeckoError,
  createClient,
  includedMap,
  num,
  parseOhlcv,
  relId,
  type Candle,
  type OhlcvResponse,
  type PoolList,
  type TokenInfo,
  type TokenResource,
  type DexResource,
} from "./coingecko";
import { computeFeatures, FEATURE_LABEL, type FeatureName, type FeatureVector } from "./features";
import { dexFamily, HORIZON_LABEL, METHOD } from "./methodology";
import { contributions, predict } from "./model";
import { primaryModel } from "./models";
import { getFlags, getMint, getTopHolders, isAddress, type Flag, type Holder, type MintInfo } from "./solana";

const cg = createClient({ rpm: 300, maxRetries: 2 });

export type Reason = { feature: FeatureName; text: string; direction: "risk" | "safety"; weight: number };
export type RedFlag = { id: string; level: "ok" | "warn" | "bad" | "unknown"; title: string; detail: string };

export type TokenReport = {
  mint: string;
  pool: string;
  name: string;
  symbol: string;
  image: string | null;
  dex: string | null;
  dexName: string | null;
  launchpad: string;
  launchPool: string;
  createdAt: string | null;
  ageHours: number | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  txns24h: { buys: number; sells: number } | null;
  fdvUsd: number | null;
  score: null | {
    value: number; // 0–100 = P(dead) × 100, clamped to 1–99
    aliveProb: number; // P(still trading at the horizon)
    horizonHours: number;
    horizonLabel: string;
    reasons: Reason[];
  };
  scoreNote: string | null;
  tradingNow: boolean;
  redFlags: RedFlag[];
  holders: Holder[];
  topHolderShareExPool: number | null;
  mintInfo: MintInfo | null;
  cgInfo: TokenInfo["data"]["attributes"] | null;
  flags: { rug: number; vouch: number; recent: Flag[] };
  hourly: Candle[];
  fetchedAt: string;
};

export class NotFound extends Error {}

const usd = (v: number) =>
  v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}k` : `$${v.toFixed(0)}`;

/** Plain-language sentence for a feature's push on the score. */
function reasonText(name: FeatureName, f: FeatureVector, risk: boolean): string {
  switch (name) {
    case "log_volume": {
      const v = Math.expm1(f.log_volume);
      return risk ? `Only ${usd(v)} traded in its first hour` : `${usd(v)} traded in its first hour — more than most launches`;
    }
    case "active_slots":
      return risk ? `Trades happened in just ${Math.round(f.active_slots * 12)} of the first twelve 5-minute slots` : `Steady trading through the first hour (${Math.round(f.active_slots * 12)} of 12 slots)`;
    case "late_volume_share":
      return risk ? `Trading faded by the end of the first hour` : `Trading was still picking up at the end of the first hour`;
    case "log_return":
      return risk ? `Price was ${f.log_return < 0 ? "down" : "up"} ${Math.abs(Math.round((Math.exp(f.log_return) - 1) * 100))}% after one hour` : `Price held up over the first hour (${Math.round((Math.exp(f.log_return) - 1) * 100)}%)`;
    case "log_max_gain":
      return risk ? `A ${Math.round((Math.exp(f.log_max_gain) - 1) * 100)}% spike right after launch` : `No extreme spike right after launch`;
    case "close_vs_high":
      return risk ? `By hour one it was ${Math.round((1 - f.close_vs_high) * 100)}% below its peak` : `By hour one it was close to its peak`;
    case "last_trade_min":
      return risk ? `Last trade in the first hour came at minute ${Math.round(f.last_trade_min * 60)}` : `Still trading at the end of the first hour`;
    case "biggest_slot_share":
      return risk ? `${Math.round(f.biggest_slot_share * 100)}% of first-hour volume came in one 5-minute burst` : `Volume spread across the hour, not one burst`;
    default:
      return `${FEATURE_LABEL[name]}: ${risk ? "raises" : "lowers"} the risk in our data`;
  }
}

async function resolvePool(input: string) {
  // Most people paste a token mint: take its most liquid pool.
  try {
    const r = await cg.get<PoolList>(`/onchain/networks/solana/tokens/${input}/pools`, { include: "base_token,quote_token,dex", page: 1 });
    if (r.data.length) return { list: r, pool: r.data[0], mint: input };
  } catch (e) {
    if (!(e instanceof CoinGeckoError) || e.status !== 404) throw e;
  }
  // Otherwise maybe it's a pool address.
  try {
    const r = await cg.get<{ data: PoolList["data"][number]; included?: PoolList["included"] }>(`/onchain/networks/solana/pools/${input}`, { include: "base_token,quote_token,dex" });
    const mint = relId(r.data.relationships?.base_token)?.replace(/^solana_/, "") ?? null;
    if (mint) return { list: { data: [r.data], included: r.included }, pool: r.data, mint };
  } catch (e) {
    if (!(e instanceof CoinGeckoError) || e.status !== 404) throw e;
  }
  throw new NotFound(`No Solana pool found for ${input}`);
}

export async function checkToken(input: string): Promise<TokenReport> {
  if (!isAddress(input)) throw new NotFound("That doesn't look like a Solana address");
  const { list, pool, mint } = await resolvePool(input);
  const inc = includedMap(list.included);
  const a = pool.attributes;
  const base = inc.get(relId(pool.relationships?.base_token) ?? "") as TokenResource | undefined;
  const dexRes = inc.get(relId(pool.relationships?.dex) ?? "") as DexResource | undefined;
  const quoteId = relId(pool.relationships?.quote_token)?.replace(/^solana_/, "") ?? null;
  // The launch pool (earliest of the token's pools) defines its age and the first-hour features —
  // e.g. a pump.fun token that migrated to PumpSwap is scored on its bonding-curve launch.
  // The most liquid pool (`pool`) is used for current price and activity.
  const launch = [...list.data]
    .filter((p) => p.attributes.pool_created_at)
    .sort((x, y) => Date.parse(x.attributes.pool_created_at!) - Date.parse(y.attributes.pool_created_at!))[0] ?? pool;
  const dex = relId(launch.relationships?.dex);
  const launchQuote = relId(launch.relationships?.quote_token)?.replace(/^solana_/, "") ?? quoteId;
  const createdAt = launch.attributes.pool_created_at;
  const t0 = createdAt ? Math.floor(Date.parse(createdAt) / 1000) : null;
  const ageHours = t0 ? (Date.now() / 1000 - t0) / 3600 : null;
  const poolAddrs = list.data.map((p) => p.attributes.address);

  const [hourlyR, m5R, infoR, mintR, flagsR] = await Promise.allSettled([
    cg.get<OhlcvResponse>(`/onchain/networks/solana/pools/${a.address}/ohlcv/hour`, { limit: 168, currency: "usd" }),
    t0
      ? cg.get<OhlcvResponse>(`/onchain/networks/solana/pools/${launch.attributes.address}/ohlcv/minute`, { aggregate: 5, before_timestamp: t0 + 6 * 3600, limit: 80, currency: "usd" })
      : Promise.reject(new Error("no creation time")),
    cg.get<TokenInfo>(`/onchain/networks/solana/tokens/${mint}/info`),
    getMint(mint),
    getFlags(mint),
  ]);
  const hourly = hourlyR.status === "fulfilled" ? parseOhlcv(hourlyR.value) : [];
  const m5 = m5R.status === "fulfilled" ? parseOhlcv(m5R.value) : [];
  const info = infoR.status === "fulfilled" ? infoR.value.data.attributes : null;
  const mintInfo = mintR.status === "fulfilled" ? mintR.value : null;
  const flags = flagsR.status === "fulfilled" ? flagsR.value : [];

  let holders: Holder[] = [];
  if (mintInfo) {
    const supplyUi = Number(mintInfo.supply) / 10 ** mintInfo.decimals;
    holders = await getTopHolders(mint, supplyUi, poolAddrs).catch(() => []);
  }
  const exPool = holders.filter((h) => !h.isPool);
  const topHolderShareExPool = holders.length ? exPool.slice(0, 10).reduce((s, h) => s + h.share, 0) : null;

  // ---- Measured score (only for launches inside the model's domain) ----
  const model = primaryModel();
  let score: TokenReport["score"] = null;
  let scoreNote: string | null = null;
  if (!model) scoreNote = "The model hasn't been trained yet.";
  else if (!t0 || ageHours === null) scoreNote = "We couldn't find when this pool launched.";
  else if (ageHours < METHOD.featureWindowMinutes / 60) scoreNote = `Too new: the score needs the first ${METHOD.featureWindowMinutes} minutes of trading. Check back at ${new Date((t0 + METHOD.featureWindowMinutes * 60) * 1000).toUTCString().slice(17, 22)} UTC.`;
  else if (info?.coingecko_coin_id) scoreNote = "This token is listed on CoinGecko — an established coin, not a fresh launch. The score is built for new launches, so we only show on-chain checks and current activity.";
  else if (ageHours > 24 * 14) scoreNote = "The score is built for new launches (first two weeks). This token is older, so we only show its on-chain checks and current activity.";
  else if (m5R.status === "rejected") scoreNote = "Couldn't load the first hour of trading, so no score.";
  if (model && !scoreNote && t0) {
    const f = computeFeatures({ createdAt: t0, dex, quoteMint: launchQuote, m5 });
    const p = predict(model, f);
    const reasons: Reason[] = contributions(model, f)
      .filter((c) => !c.name.startsWith("hour_") && Math.abs(c.logit) > 0.05)
      .slice(0, 4)
      .map((c) => ({ feature: c.name, direction: c.logit > 0 ? "risk" : "safety", weight: c.logit, text: reasonText(c.name, f, c.logit > 0) }));
    score = { value: Math.min(99, Math.max(1, Math.round(p * 100))), aliveProb: 1 - p, horizonHours: model.horizonHours, horizonLabel: HORIZON_LABEL[model.horizonHours] ?? `${model.horizonHours} h`, reasons };
  }

  // ---- Is it trading right now? Same rule as the study, applied to the last 24 h. ----
  const vol24 = num(a.volume_usd?.h24) ?? 0;
  const peak = hourly.reduce((m, c) => Math.max(m, c[4]), 0);
  const last = hourly.at(-1)?.[4] ?? 0;
  const tradingNow = vol24 >= METHOD.minVolumeUsd && (peak === 0 || last >= peak * METHOD.minCloseVsPeak);

  // ---- On-chain red flags (shown, NOT part of the measured score) ----
  const redFlags: RedFlag[] = [];
  const mintAuth = mintInfo ? mintInfo.mintAuthority : info?.mint_authority && info.mint_authority !== "no" ? info.mint_authority : info?.mint_authority === "no" ? null : undefined;
  const freezeAuth = mintInfo ? mintInfo.freezeAuthority : info?.freeze_authority && info.freeze_authority !== "no" ? info.freeze_authority : info?.freeze_authority === "no" ? null : undefined;
  redFlags.push(
    mintAuth === undefined
      ? { id: "mint", level: "unknown", title: "Mint authority", detail: "Couldn't read the mint account." }
      : mintAuth
        ? { id: "mint", level: "bad", title: "New tokens can still be minted", detail: `Mint authority is active (${mintAuth.slice(0, 4)}…${mintAuth.slice(-4)}). The owner can print more and dilute holders.` }
        : { id: "mint", level: "ok", title: "Supply is fixed", detail: "Mint authority is revoked — nobody can print more." },
  );
  redFlags.push(
    freezeAuth === undefined
      ? { id: "freeze", level: "unknown", title: "Freeze authority", detail: "Couldn't read the mint account." }
      : freezeAuth
        ? { id: "freeze", level: "bad", title: "Wallets can be frozen", detail: "Freeze authority is active: the owner can block holders from selling." }
        : { id: "freeze", level: "ok", title: "Can't freeze wallets", detail: "Freeze authority is revoked." },
  );
  if (topHolderShareExPool !== null) {
    const s = topHolderShareExPool;
    redFlags.push({
      id: "holders",
      level: s > 0.5 ? "bad" : s > 0.25 ? "warn" : "ok",
      title: `Top 10 wallets hold ${s < 0.1 ? (s * 100).toFixed(1) : (s * 100).toFixed(0)}%`,
      detail: "Of total supply, not counting the trading pool itself. Concentrated supply can be dumped at once.",
    });
  } else if (info?.holders?.distribution_percentage?.top_10 != null) {
    const s = Number(info.holders.distribution_percentage.top_10) / 100;
    redFlags.push({ id: "holders", level: s > 0.5 ? "bad" : s > 0.25 ? "warn" : "ok", title: `Top 10 holders: ${(s * 100).toFixed(0)}%`, detail: "From CoinGecko holder data (beta)." });
  }
  if (info?.is_honeypot === true) redFlags.push({ id: "honeypot", level: "bad", title: "Flagged as a honeypot", detail: "CoinGecko marks this token as one you may not be able to sell." });
  if (info?.holders?.count != null) redFlags.push({ id: "holdercount", level: info.holders.count < 100 ? "warn" : "ok", title: `${info.holders.count.toLocaleString("en-US")} holder${info.holders.count === 1 ? "" : "s"}`, detail: "From CoinGecko holder data (beta)." });
  if (typeof info?.gt_score === "number") redFlags.push({ id: "gtscore", level: info.gt_score < 30 ? "warn" : "ok", title: `GeckoTerminal score ${Math.round(info.gt_score)}/100`, detail: "CoinGecko's own trust score (pool, transactions, creation, info, holders)." });
  if (!tradingNow) redFlags.push({ id: "dead", level: "bad", title: "Not really trading anymore", detail: `Under ${usd(METHOD.minVolumeUsd)} traded in the last 24 h, or price is down 90%+ from its peak.` });

  return {
    mint,
    pool: a.address,
    name: base?.attributes.name ?? a.name,
    symbol: base?.attributes.symbol ?? a.name.split(" / ")[0],
    image: info?.image_url && !info.image_url.includes("missing") ? info.image_url : (base?.attributes.image_url ?? null),
    dex,
    dexName: dexRes?.attributes.name ?? dex,
    launchpad: dexFamily(dex),
    launchPool: launch.attributes.address,
    createdAt,
    ageHours,
    priceUsd: num(a.base_token_price_usd),
    liquidityUsd: num(a.reserve_in_usd),
    volume24hUsd: vol24,
    txns24h: a.transactions?.h24 ? { buys: a.transactions.h24.buys, sells: a.transactions.h24.sells } : null,
    fdvUsd: num(a.fdv_usd),
    score,
    scoreNote,
    tradingNow,
    redFlags,
    holders,
    topHolderShareExPool,
    mintInfo,
    cgInfo: info,
    flags: { rug: flags.filter((f) => f.kind === "rug").length, vouch: flags.filter((f) => f.kind === "vouch").length, recent: flags.slice(0, 10) },
    hourly,
    fetchedAt: new Date().toISOString(),
  };
}

export type TokenResult = { ok: true; report: TokenReport } | { ok: false; notFound: boolean; error: string };

/** Cached for a few minutes per address so a shared link doesn't burn API credits. */
export async function getTokenReport(input: string): Promise<TokenResult> {
  "use cache";
  try {
    const report = await checkToken(input);
    cacheLife("minutes");
    return { ok: true, report };
  } catch (e) {
    cacheLife("seconds");
    return { ok: false, notFound: e instanceof NotFound, error: (e as Error).message };
  }
}
