/**
 * npm run collect  — builds the launch cohort from CoinGecko onchain data.
 *
 * 1. For every launch hour aged 24–167 h, find how many pools GeckoTerminal indexed
 *    (megafilter, pool_created_hour_min/max) and sample K random pages (stratified, seeded).
 * 2. For each sampled pool fetch hourly OHLCV (full life, ≤1000 h) and 5-minute OHLCV of its first 6 h.
 * 3. Measure index retention: how many pools of a launch hour are still listed N days later.
 *
 * Resumable: everything is cached under .cache/. Flags:
 *   --pages=4          pages sampled per hour bucket
 *   --refresh-hourly   re-download hourly OHLCV for every pool already in the cohort (extends labels)
 *   --skip-sample      don't sample new buckets, only (re)fetch OHLCV
 */
import { config } from "dotenv";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createClient,
  includedMap,
  relId,
  stripNet,
  type OhlcvResponse,
  type PoolList,
  type TokenResource,
} from "../src/lib/coingecko";

config({ path: ".env.local" });
config();

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  }),
);
const PAGES = Number(args.pages ?? 4);
const MIN_AGE = Number(args["min-age"] ?? 24);
const MAX_AGE = Number(args["max-age"] ?? 167);
const CACHE = ".cache";
const DATA = "data";
for (const d of [CACHE, join(CACHE, "ohlcv-h"), join(CACHE, "ohlcv-m5"), DATA]) mkdirSync(d, { recursive: true });

const cg = createClient({ rpm: Number(args.rpm ?? 400) });

export type CohortPool = {
  address: string;
  name: string;
  createdAt: string;
  dex: string | null;
  baseMint: string | null;
  baseSymbol: string | null;
  quoteMint: string | null;
  quoteSymbol: string | null;
  bucketHourUtc: string;
  sampledAt: string;
};

type Cohort = {
  pools: Record<string, CohortPool>;
  buckets: Record<string, { pools: number; pagesSampled: number[]; measuredAt: string }>;
};

const cohortPath = join(CACHE, "cohort.json");
const cohort: Cohort = existsSync(cohortPath)
  ? JSON.parse(readFileSync(cohortPath, "utf8"))
  : { pools: {}, buckets: {} };
const saveCohort = () => writeFileSync(cohortPath, JSON.stringify(cohort));

// Deterministic RNG so the sample is reproducible for a given run date.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(Number(args.seed ?? 20261210));

const megafilter = (ageMin: number, page: number) =>
  cg.get<PoolList>("/onchain/pools/megafilter", {
    networks: "solana",
    pool_created_hour_min: ageMin,
    pool_created_hour_max: ageMin + 1,
    sort: "pool_created_at_desc",
    include: "base_token,quote_token,dex",
    page,
  });

/** Number of pools in the age bucket [ageMin, ageMin+1) h: binary search over pages. */
async function bucketSize(ageMin: number): Promise<{ pages: number; pools: number }> {
  let lo = 0;
  let hi = 500;
  let lastCount = 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const r = await megafilter(ageMin, mid);
    if (r.data.length) {
      lo = mid;
      lastCount = r.data.length;
    } else hi = mid - 1;
  }
  if (lo === 0) return { pages: 0, pools: 0 };
  if (lastCount === 0) lastCount = (await megafilter(ageMin, lo)).data.length;
  return { pages: lo, pools: (lo - 1) * 20 + lastCount };
}

async function pmap<T, R>(items: T[], conc: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: conc }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k], k);
        done++;
        if (done % 200 === 0) console.log(`  … ${done}/${items.length}`);
      }
    }),
  );
  return out;
}

async function sampleBuckets() {
  const ages: number[] = [];
  for (let a = MIN_AGE; a <= MAX_AGE; a++) ages.push(a);
  console.log(`Sampling ${ages.length} launch-hour buckets × ${PAGES} pages`);
  let added = 0;
  await pmap(ages, 6, async (age) => {
    const now = Date.now();
    const { pages, pools } = await bucketSize(age);
    // Bucket label: the UTC hour the pools in this age band were launched in (approx.; the band slides with time).
    const hourKey = new Date(Math.floor((now - (age + 0.5) * 3600e3) / 3600e3) * 3600e3).toISOString();
    if (!pages) return;
    const chosen = new Set<number>();
    while (chosen.size < Math.min(PAGES, pages)) chosen.add(1 + Math.floor(rng() * pages));
    for (const page of chosen) {
      const r = await megafilter(age, page);
      const inc = includedMap(r.included);
      for (const p of r.data) {
        const a = p.attributes;
        if (!a.pool_created_at || cohort.pools[a.address]) continue;
        const base = inc.get(relId(p.relationships?.base_token) ?? "") as TokenResource | undefined;
        const quote = inc.get(relId(p.relationships?.quote_token) ?? "") as TokenResource | undefined;
        cohort.pools[a.address] = {
          address: a.address,
          name: a.name,
          createdAt: a.pool_created_at,
          dex: relId(p.relationships?.dex),
          baseMint: base?.attributes.address ?? stripNet(relId(p.relationships?.base_token)),
          baseSymbol: base?.attributes.symbol ?? null,
          quoteMint: quote?.attributes.address ?? stripNet(relId(p.relationships?.quote_token)),
          quoteSymbol: quote?.attributes.symbol ?? null,
          bucketHourUtc: hourKey,
          sampledAt: new Date().toISOString(),
        };
        added++;
      }
    }
    cohort.buckets[hourKey] = { pools, pagesSampled: [...chosen], measuredAt: new Date().toISOString() };
  });
  saveCohort();
  console.log(`Added ${added} pools; cohort size ${Object.keys(cohort.pools).length}`);
}

/** How many pools of a launch hour are still in GeckoTerminal's index N days later. */
async function retention() {
  const ages = [24, 48, 72, 96, 120, 144, 168, 192, 216, 240, 288, 336, 408, 480, 552, 624, 720];
  console.log(`Measuring index retention at ${ages.length} ages`);
  const rows = await pmap(ages, 4, async (age) => ({ ageHours: age, ...(await bucketSize(age)) }));
  const out = { measuredAt: new Date().toISOString(), note: "Pools listed by the CoinGecko onchain megafilter per 1-hour launch window, by age of the window.", rows };
  writeFileSync(join(DATA, "index-retention.json"), JSON.stringify(out, null, 2));
  console.log(rows.map((r) => `${r.ageHours}h:${r.pools}`).join("  "));
}

async function fetchOhlcv(refreshHourly: boolean) {
  const pools = Object.values(cohort.pools);
  const todo = pools.filter((p) => refreshHourly || !existsSync(join(CACHE, "ohlcv-h", `${p.address}.json`)) || !existsSync(join(CACHE, "ohlcv-m5", `${p.address}.json`)));
  console.log(`Fetching OHLCV for ${todo.length} pools`);
  let failed = 0;
  await pmap(todo, Number(args.conc ?? 25), async (p) => {
    const hPath = join(CACHE, "ohlcv-h", `${p.address}.json`);
    const mPath = join(CACHE, "ohlcv-m5", `${p.address}.json`);
    try {
      if (refreshHourly || !existsSync(hPath)) {
        const r = await cg.get<OhlcvResponse>(`/onchain/networks/solana/pools/${p.address}/ohlcv/hour`, { limit: 1000, currency: "usd" });
        writeFileSync(hPath, JSON.stringify({ fetchedAt: new Date().toISOString(), ohlcv: r.data.attributes.ohlcv_list }));
      }
      if (!existsSync(mPath)) {
        const t0 = Math.floor(Date.parse(p.createdAt) / 1000);
        const r = await cg.get<OhlcvResponse>(`/onchain/networks/solana/pools/${p.address}/ohlcv/minute`, {
          aggregate: 5,
          before_timestamp: t0 + 6 * 3600,
          limit: 80,
          currency: "usd",
        });
        writeFileSync(mPath, JSON.stringify({ fetchedAt: new Date().toISOString(), ohlcv: r.data.attributes.ohlcv_list }));
      }
    } catch (e) {
      failed++;
      const msg = (e as Error).message;
      writeFileSync(join(CACHE, "errors.log"), `${new Date().toISOString()} ${p.address} ${msg}\n`, { flag: "a" });
    }
  });
  console.log(`OHLCV done, ${failed} failures (see .cache/errors.log)`);
}

async function main() {
  const t = Date.now();
  if (args["skip-sample"] !== "true") await sampleBuckets();
  if (args["skip-retention"] !== "true") await retention();
  await fetchOhlcv(args["refresh-hourly"] === "true");
  console.log(`Finished in ${((Date.now() - t) / 60000).toFixed(1)} min`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
