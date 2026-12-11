import "server-only";
import { cacheLife } from "next/cache";
import { createClient, type PoolList } from "./coingecko";
import { toTokens, type RecapToken } from "./recap";

export type LiveFeed = { pools: RecapToken[]; fetchedAt: string };

/** Newest Solana pools, straight from GeckoTerminal. Shared across visitors for ~15 s. */
export async function newPools(): Promise<LiveFeed> {
  "use cache";
  cacheLife({ stale: 5, revalidate: 15, expire: 120 });
  const cg = createClient({ rpm: 60 });
  const r = await cg.get<PoolList>("/onchain/networks/solana/new_pools", { include: "base_token,dex" });
  return { pools: toTokens(r, 12), fetchedAt: new Date().toISOString() };
}
