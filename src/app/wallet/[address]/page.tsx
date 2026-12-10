import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Attribution } from "@/components/Attribution";
import { fmtDateTime, fmtInt, fmtPct, fmtUsd } from "@/lib/site";
import { scanWallet } from "@/lib/wallet";

export const metadata: Metadata = { title: "Wallet scan", description: "Which tokens in a Solana wallet are still trading, and which are dead weight." };

export default function Page({ params }: PageProps<"/wallet/[address]">) {
  return (
    <Suspense fallback={<p className="text-muted">Reading the wallet&rsquo;s token accounts from Solana and prices from CoinGecko…</p>}>
      <WalletView params={params} />
    </Suspense>
  );
}

async function WalletView({ params }: { params: PageProps<"/wallet/[address]">["params"] }) {
  const { address } = await params;
  const res = await scanWallet(address);
  if (!res.ok) return <p className="text-bad">Couldn&rsquo;t scan this wallet: {res.error}</p>;
  const { tokens, heldMints, scanned } = res.scan;
  const priced = tokens.filter((t) => t.trading !== null);
  const dead = priced.filter((t) => !t.trading);
  const deadValue = dead.reduce((s, t) => s + (t.valueUsd ?? 0), 0);
  return (
    <div className="space-y-6">
      <header>
        <p className="mb-2 text-sm font-medium uppercase tracking-wider text-s1">Wallet scan</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {priced.length ? (
            <>
              <span className="text-bad">{fmtInt(dead.length)}</span> of {fmtInt(priced.length)} tokens in this wallet have stopped trading.
            </>
          ) : (
            "No tradable tokens found in this wallet."
          )}
        </h1>
        <p className="mt-2 font-mono text-sm text-muted">{address}</p>
        {scanned < heldMints && <p className="mt-1 text-sm text-muted">Showing the first {scanned} of {heldMints} tokens held.</p>}
        {dead.length > 0 && <p className="mt-1 text-sm text-muted">On paper they&rsquo;re &ldquo;worth&rdquo; {fmtUsd(deadValue)} — but with under {fmtUsd(100)} traded a day, that value can&rsquo;t really be sold.</p>}
      </header>
      <div className="card overflow-x-auto p-2">
        <table className="w-full text-sm tnum">
          <thead className="text-left text-muted">
            <tr>
              <th className="p-2 font-normal">Token</th>
              <th className="p-2 text-right font-normal">Value</th>
              <th className="p-2 text-right font-normal">Volume 24h</th>
              <th className="p-2 font-normal">Status</th>
              <th className="p-2 font-normal" />
            </tr>
          </thead>
          <tbody>
            {tokens.map((t) => (
              <tr key={t.mint} className="border-t border-line">
                <td className="p-2">
                  <span className="font-medium">{t.symbol ?? `${t.mint.slice(0, 4)}…${t.mint.slice(-4)}`}</span>
                  {t.established && <span className="ml-2 rounded border border-line px-1 text-xs text-muted">on CoinGecko</span>}
                </td>
                <td className="p-2 text-right">{fmtUsd(t.valueUsd)}</td>
                <td className="p-2 text-right">{fmtUsd(t.volume24hUsd)}</td>
                <td className="p-2">
                  {t.trading === null ? <span className="text-muted">no market</span> : t.trading ? <span className="text-good">● trading</span> : <span className="text-bad">● dead</span>}
                </td>
                <td className="p-2 text-right">
                  <Link href={`/token/${t.mint}`} className="underline hover:text-text">Check</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted">
        &ldquo;Dead&rdquo; uses the same rule as the study: under {fmtUsd(100)} traded in the last 24 h. {priced.length > 0 && `${fmtPct(dead.length / priced.length, 0)} of this wallet's priced tokens.`} Scanned {fmtDateTime(res.scan.scannedAt)}.
      </p>
      <Attribution />
    </div>
  );
}
