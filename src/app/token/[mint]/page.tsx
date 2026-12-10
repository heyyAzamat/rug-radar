import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Attribution } from "@/components/Attribution";
import { PriceChart } from "@/components/charts";
import { CopyButton } from "@/components/CopyButton";
import { SearchBox } from "@/components/SearchBox";
import { primaryMetrics } from "@/lib/models";
import { blinkUrl, shareOnXUrl } from "@/lib/blink";
import { fmtDateTime, fmtInt, fmtPct, fmtUsd, SITE_URL } from "@/lib/site";
import { getTokenReport, type RedFlag, type TokenReport } from "@/lib/token";
import { isWallet } from "@/lib/solana";
import { redirect } from "next/navigation";

export async function generateMetadata({ params }: PageProps<"/token/[mint]">): Promise<Metadata> {
  const { mint } = await params;
  const img = `${SITE_URL}/api/og/token/${mint}`;
  return {
    title: `Token check ${mint.slice(0, 4)}…${mint.slice(-4)}`,
    description: "Rug Radar risk card: measured odds this Solana token stops trading, plus on-chain red flags.",
    openGraph: { images: [{ url: img, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", images: [img] },
  };
}

export default function Page({ params }: PageProps<"/token/[mint]">) {
  return (
    <Suspense fallback={<Loading />}>
      <TokenView params={params} />
    </Suspense>
  );
}

function Loading() {
  return (
    <div className="space-y-4">
      <div className="h-10 w-64 animate-pulse rounded-lg bg-surface" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card h-64 animate-pulse" />
        <div className="card h-64 animate-pulse lg:col-span-2" />
      </div>
      <p className="text-sm text-muted">Reading CoinGecko market data and the Solana chain…</p>
    </div>
  );
}

async function TokenView({ params }: { params: PageProps<"/token/[mint]">["params"] }) {
  const { mint } = await params;
  const res = await getTokenReport(mint);
  if (!res.ok) {
    if (res.notFound && (await isWallet(mint))) redirect(`/wallet/${mint}`);
    return (
      <div className="mx-auto max-w-xl space-y-4 py-10 text-center">
        <h1 className="text-2xl font-semibold">{res.notFound ? "We couldn't find that token" : "Something went wrong"}</h1>
        <p className="text-muted">{res.notFound ? "Make sure it's a Solana token mint or pool address that trades on a DEX." : res.error}</p>
        <SearchBox />
      </div>
    );
  }
  return <Report r={res.report} />;
}

const LEVEL: Record<RedFlag["level"], { color: string; icon: string; label: string }> = {
  ok: { color: "text-good", icon: "✓", label: "OK" },
  warn: { color: "text-warn", icon: "!", label: "Caution" },
  bad: { color: "text-bad", icon: "×", label: "Risk" },
  unknown: { color: "text-muted", icon: "?", label: "Unknown" },
};

function Report({ r }: { r: TokenReport }) {
  const pm = primaryMetrics();
  const typical = pm ? pm.test.deadRate : null;
  const chart = r.hourly.map((c) => ({
    t: new Date(c[0] * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", hour12: false, timeZone: "UTC" }),
    close: c[4],
    volume: c[5],
  }));
  const pageUrl = `${SITE_URL}/token/${r.mint}`;
  const exPool = r.holders.filter((h) => !h.isPool).slice(0, 10);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-4">
        {r.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.image} alt="" className="h-14 w-14 rounded-full border border-line object-cover" />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-full border border-line bg-surface text-lg font-semibold">{r.symbol.slice(0, 2)}</div>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold">
            {r.name} <span className="text-muted">{r.symbol}</span>
          </h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span className="font-mono">{r.mint.slice(0, 6)}…{r.mint.slice(-6)}</span>
            <CopyButton text={r.mint} />
            <span>· {r.launchpad}</span>
            {r.createdAt && <span>· launched {fmtDateTime(r.createdAt)}</span>}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2 text-sm">
          <a href={shareOnXUrl(pageUrl, r)} target="_blank" rel="noopener" className="rounded-lg border border-line px-3 py-1.5 hover:border-s1">Share on X</a>
          <a href={blinkUrl(r.mint)} target="_blank" rel="noopener" className="rounded-lg border border-line px-3 py-1.5 hover:border-s1">Open as Blink</a>
          <a href={`https://www.geckoterminal.com/solana/pools/${r.pool}`} target="_blank" rel="noopener" className="rounded-lg border border-line px-3 py-1.5 hover:border-s1">GeckoTerminal ↗</a>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Score */}
        <section className="card p-5">
          <h2 className="text-sm text-muted">Measured risk score</h2>
          {r.score ? (
            <>
              <div className="mt-2 flex items-end gap-3">
                <p className={`text-6xl font-semibold tnum ${scoreColor(r.score.value, typical)}`}>{r.score.value}</p>
                <p className="pb-2 text-muted">/ 100</p>
              </div>
              <p className="mt-2">
                Chance it&rsquo;s still trading after {r.score.horizonLabel}: <span className="font-medium tnum">{fmtPct(r.score.aliveProb, 1)}</span>
                {typical !== null && <span className="text-muted"> (typical new token: {fmtPct(1 - typical, 1)})</span>}
              </p>
              {typical !== null && typical < 1 && (
                <p className={`mt-1 font-medium ${r.score.aliveProb >= 1 - typical ? "text-good" : "text-bad"}`}>
                  {oddsText(r.score.aliveProb, 1 - typical)}
                </p>
              )}
              <p className="mt-1 text-sm text-muted">Based only on its first hour of trading. <Link href="/methodology" className="underline hover:text-text">How accurate is this?</Link></p>
              <ul className="mt-4 space-y-2 text-sm">
                {r.score.reasons.map((x) => (
                  <li key={x.feature} className="flex gap-2">
                    <span className={x.direction === "risk" ? "text-bad" : "text-good"} aria-label={x.direction === "risk" ? "raises risk" : "lowers risk"}>
                      {x.direction === "risk" ? "▲" : "▼"}
                    </span>
                    <span>{x.text}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-3 text-muted">{r.scoreNote}</p>
          )}
        </section>

        {/* Now */}
        <section className="card p-5 lg:col-span-2">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm text-muted">Price, last 7 days (hourly)</h2>
            <p className={`text-sm font-medium ${r.tradingNow ? "text-good" : "text-bad"}`}>{r.tradingNow ? "● Trading now" : "● Not really trading anymore"}</p>
          </div>
          {chart.length > 1 ? <PriceChart data={chart} /> : <p className="py-16 text-center text-muted">Not enough trades to draw a chart.</p>}
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Kv k="Price" v={fmtUsd(r.priceUsd)} />
            <Kv k="Volume 24h" v={fmtUsd(r.volume24hUsd)} />
            <Kv k="Pool liquidity" v={fmtUsd(r.liquidityUsd)} />
            <Kv k="Trades 24h" v={r.txns24h ? `${fmtInt(r.txns24h.buys)} buys · ${fmtInt(r.txns24h.sells)} sells` : "—"} />
          </dl>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <h2 className="text-lg font-semibold">On-chain checks</h2>
          <p className="mb-4 text-sm text-muted">Read live from Solana and CoinGecko. Shown for context — these are not part of the measured score, because we can&rsquo;t know what they looked like at launch for past tokens.</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {r.redFlags.map((f) => (
              <li key={f.id} className="flex gap-3 rounded-xl border border-line p-3">
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-bold ${LEVEL[f.level].color}`} aria-label={LEVEL[f.level].label}>
                  {LEVEL[f.level].icon}
                </span>
                <div>
                  <p className="font-medium">{f.title}</p>
                  <p className="text-sm text-muted">{f.detail}</p>
                </div>
              </li>
            ))}
          </ul>
          {exPool.length > 0 && (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-muted hover:text-text">Top wallets (excluding the pool)</summary>
              <table className="mt-2 w-full tnum">
                <tbody>
                  {exPool.map((h) => (
                    <tr key={h.tokenAccount} className="border-t border-line">
                      <td className="py-1 font-mono">
                        <a href={`https://solscan.io/account/${h.owner ?? h.tokenAccount}`} target="_blank" rel="noopener" className="hover:underline">
                          {(h.owner ?? h.tokenAccount).slice(0, 6)}…{(h.owner ?? h.tokenAccount).slice(-4)}
                        </a>
                      </td>
                      <td className="py-1 text-right">{fmtPct(h.share, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}
        </section>

        <section className="card p-5">
          <h2 className="text-lg font-semibold">Community signal</h2>
          <p className="mb-4 text-sm text-muted">Flags are Solana transactions anyone can send from the Blink. Not part of the score.</p>
          <div className="flex gap-3">
            <div className="flex-1 rounded-xl border border-line p-3 text-center">
              <p className="text-3xl font-semibold tnum text-bad">{r.flags.rug}</p>
              <p className="text-sm text-muted">flagged as rug</p>
            </div>
            <div className="flex-1 rounded-xl border border-line p-3 text-center">
              <p className="text-3xl font-semibold tnum text-good">{r.flags.vouch}</p>
              <p className="text-sm text-muted">vouched</p>
            </div>
          </div>
          {r.flags.recent.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-muted">
              {r.flags.recent.map((f) => (
                <li key={f.signature}>
                  <a href={`https://solscan.io/tx/${f.signature}`} target="_blank" rel="noopener" className="font-mono hover:underline">{f.signature.slice(0, 10)}…</a> · {f.kind}
                  {f.time ? ` · ${fmtDateTime(new Date(f.time * 1000).toISOString())}` : ""}
                </li>
              ))}
            </ul>
          )}
          <a href={blinkUrl(r.mint)} target="_blank" rel="noopener" className="mt-4 block rounded-xl bg-s1 py-2 text-center font-medium text-white hover:brightness-110">
            Flag or vouch with your wallet
          </a>
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Attribution inline />
        <p className="text-xs text-muted">Checked {fmtDateTime(r.fetchedAt)}</p>
      </div>
    </div>
  );
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-muted">{k}</dt>
      <dd className="tnum">{v}</dd>
    </div>
  );
}

function oddsText(p: number, base: number) {
  const m = p / base;
  if (m >= 1.15) return `${m >= 10 ? Math.round(m) : m.toFixed(1)}× better odds than a typical launch`;
  if (m <= 0.87) return `${(1 / m) >= 10 ? Math.round(1 / m) : (1 / m).toFixed(1)}× worse odds than a typical launch`;
  return "About as likely to survive as a typical launch";
}

function scoreColor(v: number, typical: number | null) {
  const t = typical !== null ? typical * 100 : 90;
  if (v >= t) return "text-bad";
  if (v >= t - 15) return "text-warn";
  return "text-good";
}
