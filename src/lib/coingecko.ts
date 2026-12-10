/**
 * Minimal CoinGecko Pro API client (works in Next.js server code and in Node scripts).
 * Docs: https://docs.coingecko.com/reference/authentication
 * Base URL + header `x-cg-pro-api-key`. Every HTTP 200 costs 1 credit; 4xx/5xx count toward the
 * per-minute limit, so we self-throttle and back off on 429/5xx.
 */

export const CG_BASE = "https://pro-api.coingecko.com/api/v3";
export const SOLANA = "solana";

export class CoinGeckoError extends Error {
  constructor(
    public status: number,
    public path: string,
    message: string,
  ) {
    super(message);
  }
}

type Opts = {
  apiKey?: string;
  /** Max requests per minute (we stay under the plan limit). */
  rpm?: number;
  maxRetries?: number;
  fetchImpl?: typeof fetch;
  /** Next.js fetch cache hint (seconds); ignored outside Next. */
  revalidate?: number;
};

export function createClient(opts: Opts = {}) {
  const apiKey = opts.apiKey ?? process.env.COINGECKO_API_KEY;
  const rpm = opts.rpm ?? 400;
  const maxRetries = opts.maxRetries ?? 5;
  const f = opts.fetchImpl ?? fetch;
  const gap = 60_000 / rpm;
  let next = 0;

  async function slot() {
    const now = Date.now();
    const at = Math.max(now, next);
    next = at + gap;
    if (at > now) await new Promise((r) => setTimeout(r, at - now));
  }

  async function get<T>(path: string, params: Record<string, string | number | boolean | undefined> = {}, revalidate = opts.revalidate): Promise<T> {
    if (!apiKey) throw new CoinGeckoError(0, path, "COINGECKO_API_KEY is not set");
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined) qs.set(k, String(v));
    const url = `${CG_BASE}${path}${qs.size ? `?${qs}` : ""}`;
    for (let attempt = 0; ; attempt++) {
      await slot();
      let res: Response;
      try {
        const init: RequestInit & { next?: { revalidate: number } } = {
          headers: { accept: "application/json", "x-cg-pro-api-key": apiKey },
        };
        if (revalidate !== undefined) init.next = { revalidate };
        res = await f(url, init);
      } catch (e) {
        if (attempt >= maxRetries) throw e;
        await backoff(attempt);
        continue;
      }
      if (res.ok) return (await res.json()) as T;
      if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
        const ra = Number(res.headers.get("retry-after"));
        await backoff(attempt, Number.isFinite(ra) && ra > 0 ? ra * 1000 : undefined);
        continue;
      }
      const body = await res.text().catch(() => "");
      throw new CoinGeckoError(res.status, path, `CoinGecko ${res.status} on ${path}: ${body.slice(0, 200)}`);
    }
  }

  return { get };
}

function backoff(attempt: number, ms?: number) {
  const wait = ms ?? Math.min(30_000, 1000 * 2 ** attempt) * (0.75 + Math.random() * 0.5);
  return new Promise((r) => setTimeout(r, wait));
}

export type CgClient = ReturnType<typeof createClient>;

// ---------- Response shapes (only the fields we use) ----------

export type JsonApiRef = { id: string; type: string };

export type PoolResource = {
  id: string; // "solana_<address>"
  type: "pool";
  attributes: {
    address: string;
    name: string;
    pool_created_at: string | null;
    base_token_price_usd: string | null;
    reserve_in_usd: string | null;
    fdv_usd: string | null;
    market_cap_usd: string | null;
    price_change_percentage?: Record<string, string | null>;
    transactions?: Record<string, { buys: number; sells: number; buyers?: number; sellers?: number }>;
    volume_usd?: Record<string, string | null>;
    locked_liquidity_percentage?: string | null;
  };
  relationships?: {
    base_token?: { data: JsonApiRef | null };
    quote_token?: { data: JsonApiRef | null };
    dex?: { data: JsonApiRef | null };
  };
};

export type TokenResource = {
  id: string;
  type: "token";
  attributes: { address: string; name: string; symbol: string; decimals?: number; image_url?: string | null };
};

export type DexResource = { id: string; type: "dex"; attributes: { name: string } };

export type PoolList = { data: PoolResource[]; included?: (TokenResource | DexResource)[] };
export type PoolOne = { data: PoolResource; included?: (TokenResource | DexResource)[] };

/** [unix seconds, open, high, low, close, volume_usd] — newest first. */
export type Candle = [number, number, number, number, number, number];
export type OhlcvResponse = { data: { attributes: { ohlcv_list: Candle[] } } };

export type TokenInfo = {
  data: {
    attributes: {
      address: string;
      name: string;
      symbol: string;
      image_url?: string | null;
      coingecko_coin_id?: string | null;
      gt_score?: number | null;
      gt_verified?: boolean;
      holders?: { count: number | null; distribution_percentage?: Record<string, string | number | null> | null; last_updated?: string | null } | null;
      mint_authority?: string | null;
      freeze_authority?: string | null;
      is_honeypot?: boolean | "unknown" | null;
      developer_holding_percentage?: number | string | null;
      launchpad_details?: unknown;
      websites?: string[];
      twitter_handle?: string | null;
    };
  };
};

// ---------- Helpers ----------

export const poolAddress = (p: PoolResource) => p.attributes.address;
export const relId = (r?: { data: JsonApiRef | null }) => r?.data?.id ?? null;
/** "solana_ABC" -> "ABC" */
export const stripNet = (id: string | null) => (id ? id.replace(/^solana_/, "") : null);

export function includedMap(included: PoolList["included"] = []) {
  const m = new Map<string, TokenResource | DexResource>();
  for (const r of included) m.set(r.id, r);
  return m;
}

export const num = (v: string | number | null | undefined) => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Normalise an OHLCV response to oldest-first candles. */
export function parseOhlcv(r: OhlcvResponse): Candle[] {
  const list = r?.data?.attributes?.ohlcv_list ?? [];
  return [...list].map((c) => c.map(Number) as Candle).sort((a, b) => a[0] - b[0]);
}
