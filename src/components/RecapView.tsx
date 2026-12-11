import Link from "next/link";
import { Attribution } from "./Attribution";
import { DotSphere } from "./DotSphere";
import { CountUp, LiveBadge, LiveLaunches, SinceOpened } from "./Live";
import { fmtChange, type Recap, type RecapToken } from "@/lib/recap";
import { storedRecaps } from "@/lib/recaps";
import { fmtDateTime, fmtPct, fmtUsd, SITE_URL } from "@/lib/site";

export function RecapView({ recap: r, live }: { recap: Recap; live: boolean }) {
  const ogUrl = live ? `${SITE_URL}/api/og/recap` : `${SITE_URL}/api/og/recap?date=${r.date}`;
  const pageUrl = live ? `${SITE_URL}/recap` : `${SITE_URL}/recap/${r.date}`;
  const tweet = `${r.headline} — via Rug Radar`;
  return (
    <div className="space-y-8">
      <header>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <p className="eyebrow">Daily recap · {r.date}</p>
          {live && <LiveBadge since={r.generatedAt} />}
        </div>
        <h1 className="max-w-4xl text-3xl font-medium leading-tight tracking-tight sm:text-4xl">{r.headline}</h1>
        <p className="mt-2 text-sm text-muted">
          Generated {fmtDateTime(r.generatedAt)} from live CoinGecko data{live ? "" : " (saved copy)"}. Written automatically from the numbers below.
        </p>
      </header>

      {live && (
        <div className="grid gap-4 lg:grid-cols-3">
          <section className="paper flex flex-col justify-between gap-6 p-6">
            <div className="flex items-start justify-between">
              <p className="text-sm text-black/55">Right now</p>
              <div className="flex aspect-square w-32 items-center justify-center rounded-[22px] bg-ink text-white">
                <DotSphere className="h-[82%] w-[82%]" />
              </div>
            </div>
            <SinceOpened perHour={r.launches / 24} />
          </section>
          <section className="card p-6 lg:col-span-2">
            <LiveLaunches />
          </section>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <section className="card space-y-3 p-6 leading-relaxed">
          {r.paragraphs.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>
        <section className="card p-4">
          <p className="mb-2 text-sm text-muted">Share card</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ogUrl} alt={r.headline} width={1200} height={630} className="w-full rounded-2xl border border-line" />
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <a
              href={`https://x.com/intent/post?text=${encodeURIComponent(tweet)}&url=${encodeURIComponent(pageUrl)}`}
              target="_blank"
              rel="noopener"
              className="btn btn-solid"
            >
              Share on X
            </a>
            <a href={ogUrl} download={`rug-radar-recap-${r.date}.png`} className="btn">
              Download image
            </a>
          </div>
        </section>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Big v={<CountUp value={r.launches} />} l={`tokens launched ${fmtDateTime(r.window.from)} – ${fmtDateTime(r.window.to)}`} />
        <Big v={<CountUp value={1 - r.stillTradingShare} format="pct" />} l="stopped trading two days later" tone="bad" />
        <Big v={<CountUp value={r.stillTrading} />} l={`still trading ≥ ${fmtUsd(100)} a day`} tone="good" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <TokenList title="Breakouts from that day" items={r.breakouts} />
        <TokenList title="Crashed after big volume" items={r.rugs ?? []} empty="None of yesterday's top-volume launches lost 90%+." />
        <TokenList title="Trending on Solana now" items={r.trending} />
      </div>

      <section className="card p-5">
        <h2 className="mb-3 font-medium">Where that day&rsquo;s tokens launched</h2>
        <div className="flex h-6 w-full overflow-hidden rounded-md">
          {r.dexMix.map((d, i) => (
            <div
              key={d.family}
              title={`${d.family}: ${fmtPct(d.share, 0)}`}
              style={{ width: `${d.share * 100}%`, background: `var(--s${(i % 5) + 1})`, marginRight: 2 }}
            />
          ))}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
          {r.dexMix.map((d, i) => (
            <li key={d.family} className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: `var(--s${(i % 5) + 1})` }} />
              <span className="text-text">{d.family}</span> {fmtPct(d.share, 0)}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">From a sample of ~120 of that day&rsquo;s launches, spread across the day.</p>
      </section>

      {storedRecaps.length > 0 && (
        <section>
          <h2 className="mb-2 font-medium">Past recaps</h2>
          <div className="flex flex-wrap gap-2 text-sm">
            {storedRecaps.map((x) => (
              <Link key={x.date} href={`/recap/${x.date}`} className="btn py-1">
                {x.date}
              </Link>
            ))}
          </div>
        </section>
      )}
      <Attribution />
    </div>
  );
}

function Big({ v, l, tone }: { v: React.ReactNode; l: string; tone?: "good" | "bad" }) {
  return (
    <div className="card p-5">
      <p className={`text-4xl font-medium tnum ${tone === "bad" ? "text-bad" : tone === "good" ? "text-good" : ""}`}>{v}</p>
      <p className="mt-1 text-sm text-muted">{l}</p>
    </div>
  );
}

function TokenList({ title, items, empty }: { title: string; items: RecapToken[]; empty?: string }) {
  return (
    <section className="card p-5">
      <h2 className="mb-3 font-medium">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{empty ?? "Nothing to show."}</p>
      ) : (
        <ol className="space-y-2 text-sm">
          {items.map((t) => (
            <li key={t.pool} className="flex items-center gap-2">
              {t.mint ? (
                <Link href={`/token/${t.mint}`} className="truncate font-medium hover:underline">${t.symbol.replace(/^\$+/, "")}</Link>
              ) : (
                <span className="truncate font-medium">${t.symbol.replace(/^\$+/, "")}</span>
              )}
              <span className="ml-auto tnum text-muted">{fmtUsd(t.volume24hUsd)}</span>
              {t.priceChange24hPct !== null && (
                <span className={`w-20 text-right tnum ${t.priceChange24hPct >= 0 ? "text-good" : "text-bad"}`}>{fmtChange(t.priceChange24hPct)}</span>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
