import "server-only";
import { cacheLife } from "next/cache";
import { createClient, num } from "./coingecko";
import { METHOD } from "./methodology";
import { isAddress, rpc } from "./solana";

const TOKEN_PROGRAMS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];
const cg = createClient({ rpm: 300, maxRetries: 2 });

export type WalletToken = {
  mint: string;
  symbol: string | null;
  name: string | null;
  image: string | null;
  amount: number;
  priceUsd: number | null;
  valueUsd: number | null;
  volume24hUsd: number | null;
  trading: boolean | null; // null = no market found
  established: boolean;
};

export type WalletScan = { address: string; tokens: WalletToken[]; scanned: number; heldMints: number; scannedAt: string };

type MultiTokens = {
  data: { attributes: { address: string; name: string; symbol: string; image_url: string | null; coingecko_coin_id: string | null; price_usd: string | null; volume_usd?: { h24?: string | null } } }[];
};

export async function scanWallet(address: string): Promise<{ ok: true; scan: WalletScan } | { ok: false; error: string }> {
  "use cache";
  if (!isAddress(address)) {
    cacheLife("seconds");
    return { ok: false, error: "That doesn't look like a Solana address" };
  }
  try {
    const held = new Map<string, number>();
    for (const programId of TOKEN_PROGRAMS) {
      const r = await rpc<{ value: { account: { data: { parsed: { info: { mint: string; tokenAmount: { uiAmount: number | null } } } } } }[] }>(
        "getTokenAccountsByOwner",
        [address, { programId }, { encoding: "jsonParsed" }],
      );
      for (const a of r.value) {
        const info = a.account.data.parsed.info;
        const amt = info.tokenAmount.uiAmount ?? 0;
        if (amt > 0) held.set(info.mint, (held.get(info.mint) ?? 0) + amt);
      }
    }
    // Look up at most 150 mints (5 calls of 30) to keep a scan cheap.
    const mints = [...held.keys()].slice(0, 150);
    const found = new Map<string, MultiTokens["data"][number]["attributes"]>();
    for (let i = 0; i < mints.length; i += 30) {
      const batch = mints.slice(i, i + 30);
      const r = await cg.get<MultiTokens>(`/onchain/networks/solana/tokens/multi/${batch.join(",")}`);
      for (const d of r.data) found.set(d.attributes.address, d.attributes);
    }
    const tokens: WalletToken[] = mints.map((mint) => {
      const a = found.get(mint);
      const amount = held.get(mint)!;
      const price = num(a?.price_usd);
      const vol = num(a?.volume_usd?.h24);
      return {
        mint,
        symbol: a?.symbol ?? null,
        name: a?.name ?? null,
        image: a?.image_url && !a.image_url.includes("missing") ? a.image_url : null,
        amount,
        priceUsd: price,
        valueUsd: price !== null ? price * amount : null,
        volume24hUsd: vol,
        trading: a ? (vol ?? 0) >= METHOD.minVolumeUsd : null,
        established: !!a?.coingecko_coin_id,
      };
    });
    tokens.sort((x, y) => (y.valueUsd ?? -1) - (x.valueUsd ?? -1));
    cacheLife("minutes");
    return { ok: true, scan: { address, tokens, scanned: mints.length, heldMints: held.size, scannedAt: new Date().toISOString() } };
  } catch (e) {
    cacheLife("seconds");
    return { ok: false, error: (e as Error).message };
  }
}
