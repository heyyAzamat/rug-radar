import Link from "next/link";
import { Attribution } from "@/components/Attribution";
import { SurvivalChart } from "@/components/charts";
import { LaunchBars } from "@/components/LaunchBars";
import { RetentionBars } from "@/components/RetentionBars";
import { SearchBox } from "@/components/SearchBox";
import { storedRecaps } from "@/lib/recaps";
import { at, launches, launchesPerHour, longestHorizon, metrics, plottedFamilies, retention, survival, survivalChartData, cell } from "@/lib/data";
import { HORIZON_LABEL, METHOD } from "@/lib/methodology";
import { fmtDate, fmtInt, fmtPct, fmtUsd } from "@/lib/site";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

export default function Home() {
  const recap = storedRecaps[0] ?? null;
  const examples = [
    ...(recap?.breakouts[0]?.mint ? [{ mint: recap.breakouts[0].mint, label: `$${recap.breakouts[0].symbol} (breakout)` }] : []),
    ...(recap?.rugs?.[0]?.mint ? [{ mint: recap.rugs[0].mint, label: `$${recap.rugs[0].symbol} (crashed)` }] : []),
    { mint: BONK, label: "BONK (established)" },
  ];
  const c = survival.cohort;
  const day = at(24);
  const hour = at(1);
  const longest = longestHorizon();
  const longestCell = longest ? cell(longest, "All") : undefined;
  const perHour = launchesPerHour();
  const r30 = retention.rows.find((r) => r.ageHours === 720);
  const families = plottedFamilies();
  const series = [{ key: "All", label: "All launches" }, ...families.map((f) => ({ key: f, label: f }))];
  const primary = (metrics.results as any[]).filter((r) => r.status === "ok").at(-1);

  return (
    <div className="space-y-10">
      {/* Hero */}
      <section className="grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-end">
        <div>
          <p className="mb-3 text-sm font-medium uppercase tracking-wider text-s1">Solana launch survival study</p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            {day?.share != null ? (
              <>
                <span className="text-bad">{fmtPct(1 - day.share, 0)}</span> of new Solana tokens stop trading within a day.
              </>
            ) : (
              <>How long do new Solana tokens last?</>
            )}
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">
            We followed <span className="text-text tnum">{fmtInt(c.pools)}</span> randomly sampled tokens launched {fmtDate(c.launchedFrom)}–{fmtDate(c.launchedTo)}, hour by hour.
            {hour?.share != null && (
              <>
                {" "}Only <span className="text-text">{fmtPct(hour.share, 1)}</span> were still trading after one hour.
              </>
            )}{" "}
            Paste any token to see its odds.
          </p>
          <div className="mt-6 max-w-xl">
            <SearchBox />
            {examples.length > 0 && (
              <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
                Try:
                {examples.map((e) => (
                  <Link key={e.mint} href={`/token/${e.mint}`} className="underline hover:text-text">
                    {e.label}
                  </Link>
                ))}
              </p>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Stat value={perHour ? fmtInt(perHour) : "—"} label="new Solana pools launch every hour" />
          <Stat value={hour?.share != null ? fmtPct(1 - hour.share, 0) : "—"} label="stop trading within the first hour" tone="bad" />
          <Stat
            value={longestCell?.share != null ? fmtPct(longestCell.share, 1) : "—"}
            label={`still trading after ${longest ? HORIZON_LABEL[longest.horizonHours as number] : "—"}`}
            tone="good"
          />
          <Stat
            value={r30 && perHour ? fmtPct(r30.pools / perHour, 1) : "—"}
            label="still listed on GeckoTerminal after 30 days"
          />
        </div>
      </section>

      {/* Survival curves */}
      <section className="card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold">Share of new tokens still trading, by time since launch</h2>
            <p className="text-sm text-muted">
              &ldquo;Still trading&rdquo; = at least {fmtUsd(METHOD.minVolumeUsd)} traded in the next {METHOD.windowHours} h and price not down 90%+ from its peak.{" "}
              <Link href="/methodology" className="underline hover:text-text">How we measure</Link>
            </p>
          </div>
          <span className="text-xs text-muted">n = {fmtInt(c.pools)} tokens · hover for 95% intervals</span>
        </div>
        <SurvivalChart data={survivalChartData(series.map((s) => s.key))} series={series} />
        <SurvivalTable keys={series} />
        <div className="mt-3">
          <Attribution inline />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Tokens still listed, by age</h2>
          <p className="mb-4 text-sm text-muted">
            Pools from a single launch hour that GeckoTerminal still lists. After about a week, inactive pools are dropped — so this is a rough stand-in for 30-day survival, not a measured one.
          </p>
          <RetentionBars rows={retention.rows} />
          <Attribution inline />
        </section>
        <section className="card p-5 sm:p-6">
          <h2 className="text-lg font-semibold">New Solana pools per hour</h2>
          <p className="mb-4 text-sm text-muted">Every pool indexed in each launch hour (UTC). The flood never stops.</p>
          <LaunchBars rows={launches.launches} />
          <Attribution inline />
        </section>
      </div>

      <section className="grid gap-6 lg:grid-cols-3">
        <Link href="/methodology" className="card block p-5 transition hover:border-s1">
          <p className="text-sm text-muted">Is the risk score any good?</p>
          <p className="mt-2 text-2xl font-semibold tnum">{primary ? `AUC ${primary.rocAuc.toFixed(2)}` : "Being measured"}</p>
          <p className="mt-1 text-sm text-muted">
            {primary ? `Tested on ${fmtInt(primary.test.n)} later launches it never saw. Full metrics and limits →` : "Metrics appear once enough tokens have a label →"}
          </p>
        </Link>
        <Link href="/recap" className="card block p-5 transition hover:border-s1">
          <p className="text-sm text-muted">Daily recap</p>
          <p className="mt-2 text-2xl font-semibold">{recap ? `${fmtPct(1 - recap.stillTradingShare, 1)} gone in 2 days` : "Yesterday’s launches"}</p>
          <p className="mt-1 text-sm text-muted">{recap ? `${fmtInt(recap.launches)} tokens launched in one day; ${fmtInt(recap.stillTrading)} still trade. Breakouts, crashes and a share card →` : "How many launched, how many already died, and the few that broke out. Shareable card →"}</p>
        </Link>
        <div className="card p-5">
          <p className="text-sm text-muted">Share a check on X</p>
          <p className="mt-2 text-2xl font-semibold">Solana Blink</p>
          <p className="mt-1 text-sm text-muted">Every token page is a Blink: the risk card unfurls in X, and anyone can flag a rug on-chain.</p>
        </div>
      </section>
    </div>
  );
}

function Stat({ value, label, tone }: { value: string; label: string; tone?: "good" | "bad" }) {
  return (
    <div className="card p-4">
      <p className={`text-3xl font-semibold tnum ${tone === "bad" ? "text-bad" : tone === "good" ? "text-good" : ""}`}>{value}</p>
      <p className="mt-1 text-sm text-muted">{label}</p>
    </div>
  );
}

function SurvivalTable({ keys }: { keys: { key: string; label: string }[] }) {
  const rows = survival.survival.filter((r) => [1, 6, 24, 72, 168].includes(r.horizonHours as number));
  return (
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer text-muted hover:text-text">Show as table</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full tnum">
          <thead className="text-left text-muted">
            <tr>
              <th className="py-1 pr-4 font-normal">After</th>
              {keys.map((k) => (
                <th key={k.key} className="py-1 pr-4 font-normal">{k.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.horizonHours as number} className="border-t border-line">
                <td className="py-1 pr-4">{HORIZON_LABEL[r.horizonHours as number]}</td>
                {keys.map((k) => {
                  const c = cell(r, k.key);
                  return (
                    <td key={k.key} className="py-1 pr-4">
                      {c && c.n >= METHOD.minSample ? `${fmtPct(c.share, 1)} (n=${fmtInt(c.n)})` : <span className="text-muted">not enough data</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
