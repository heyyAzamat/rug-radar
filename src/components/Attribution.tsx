import { CG_API_URL } from "@/lib/site";

/** CoinGecko attribution, per https://brand.coingecko.com/resources/attribution-guide */
export function Attribution({ inline = false, onchain = true }: { inline?: boolean; onchain?: boolean }) {
  const text = (
    <>
      Data provided by{" "}
      <a href={CG_API_URL} target="_blank" rel="noopener" className="underline hover:text-text">
        CoinGecko
      </a>
      {onchain && (
        <>
          {" "}· on-chain data via{" "}
          <a href="https://www.geckoterminal.com/solana/pools" target="_blank" rel="noopener" className="underline hover:text-text">
            GeckoTerminal
          </a>
        </>
      )}
    </>
  );
  return inline ? <span className="text-xs text-muted">{text}</span> : <p className="text-sm text-muted">{text}</p>;
}
