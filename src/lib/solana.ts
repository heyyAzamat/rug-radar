/**
 * Read-only Solana JSON-RPC helpers (no SDK needed for reads).
 * Methods: getAccountInfo (jsonParsed mint), getTokenLargestAccounts, getMultipleAccounts, getSignaturesForAddress.
 */
export const RPC_URL = () => process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";

/** Fixed public key that every Rug Radar community flag transaction references (read back via getSignaturesForAddress). */
export const FLAG_REFERENCE = "RugRadarF1ags111111111111111111111111111111";

let rpcId = 0;
export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(RPC_URL(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
  });
  if (!res.ok) throw new Error(`RPC ${method} HTTP ${res.status}`);
  const j = (await res.json()) as { result?: T; error?: { message: string } };
  if (j.error) throw new Error(`RPC ${method}: ${j.error.message}`);
  return j.result as T;
}

export type MintInfo = {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  supply: string;
  decimals: number;
  program: string;
};

export async function getMint(mint: string): Promise<MintInfo | null> {
  const r = await rpc<{ value: null | { owner: string; data: { program: string; parsed?: { type: string; info: any } } } }>("getAccountInfo", [mint, { encoding: "jsonParsed" }]);
  const parsed = r.value?.data?.parsed;
  if (!parsed || parsed.type !== "mint") return null;
  return {
    mintAuthority: parsed.info.mintAuthority ?? null,
    freezeAuthority: parsed.info.freezeAuthority ?? null,
    supply: parsed.info.supply,
    decimals: parsed.info.decimals,
    program: r.value!.data.program,
  };
}

export type Holder = { tokenAccount: string; owner: string | null; amount: number; share: number; isPool: boolean };

/**
 * Top holders by token account, resolved to owners. Accounts owned by the trading pool
 * (e.g. a pump.fun bonding curve or an AMM vault) are flagged so they aren't mistaken for whales.
 */
export async function getTopHolders(mint: string, supplyUi: number, poolAddresses: string[] = []): Promise<Holder[]> {
  const largest = await rpc<{ value: { address: string; uiAmount: number | null }[] }>("getTokenLargestAccounts", [mint]);
  const accts = largest.value.slice(0, 20);
  if (!accts.length) return [];
  const owners = await rpc<{ value: ({ data: { parsed?: { info?: { owner?: string } } } } | null)[] }>(
    "getMultipleAccounts",
    [accts.map((a) => a.address), { encoding: "jsonParsed" }],
  );
  const pools = new Set(poolAddresses);
  return accts.map((a, i) => {
    const owner = owners.value[i]?.data?.parsed?.info?.owner ?? null;
    const amount = a.uiAmount ?? 0;
    return { tokenAccount: a.address, owner, amount, share: supplyUi > 0 ? amount / supplyUi : 0, isPool: !!owner && pools.has(owner) };
  });
}

export type Flag = { signature: string; kind: "rug" | "vouch"; mint: string; signer?: string; time: number | null };

/** Parse a Rug Radar memo: "rugradar:v1:<rug|vouch>:<mint>". getSignaturesForAddress returns memos as "[len] text". */
export function parseFlagMemo(memo: string | null | undefined): { kind: "rug" | "vouch"; mint: string } | null {
  if (!memo) return null;
  const m = memo.match(/rugradar:v1:(rug|vouch):([1-9A-HJ-NP-Za-km-z]{32,44})/);
  return m ? { kind: m[1] as "rug" | "vouch", mint: m[2] } : null;
}

export async function getFlags(mint?: string, limit = 1000): Promise<Flag[]> {
  const sigs = await rpc<{ signature: string; memo: string | null; blockTime: number | null; err: unknown }[]>(
    "getSignaturesForAddress",
    [FLAG_REFERENCE, { limit }],
  );
  const out: Flag[] = [];
  for (const s of sigs) {
    if (s.err) continue;
    const f = parseFlagMemo(s.memo);
    if (f && (!mint || f.mint === mint)) out.push({ signature: s.signature, kind: f.kind, mint: f.mint, time: s.blockTime });
  }
  return out;
}

export const isAddress = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);

/** True if the address is a plain wallet (owned by the System Program), not a mint or pool. */
export async function isWallet(address: string): Promise<boolean> {
  try {
    const r = await rpc<{ value: null | { owner: string } }>("getAccountInfo", [address, { encoding: "base64", dataSlice: { offset: 0, length: 0 } }]);
    return r.value?.owner === "11111111111111111111111111111111";
  } catch {
    return false;
  }
}
