import Link from "next/link";
import { Attribution } from "@/components/Attribution";
import { DotSphere } from "@/components/DotSphere";
import { Arrow } from "@/components/Logo";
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
  const families = plottedFamilies();
  const series = [{ key: "All", label: "All launches" }, ...families.map((f) => ({ key: f, label: f }))];
  const primary = (metrics.results as any[]).filter((r) => r.status === "ok").at(-1);

  return (
    <div className="space-y-14">
      {/* Hero — mosaic of white blocks on black */}
      <section className="grid gap-3 lg:grid-cols-8 lg:grid-rows-[repeat(4,8.75rem)] lg:gap-0">
        {/* headline panel */}
        <div className="paper flex flex-col justify-center p-7 sm:p-10 lg:col-start-1 lg:col-end-6 lg:row-start-1 lg:row-end-3 lg:rounded-br-none">
          <p className="mb-4 text-sm text-black/55">Solana launch survival study</p>
          <h1 className="max-w-[17ch] text-4xl leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-[3.4rem]">
            {day?.share != null ? (
              <>
                <span className="text-[#d92d2d]">{fmtPct(1 - day.share, 0)}</span> of new Solana tokens stop trading within a day.
              </>
            ) : (
              <>How long do new Solana tokens last?</>
            )}
          </h1>
        </div>

        {/* intro + search */}
        <div className="flex flex-col justify-end gap-5 py-2 lg:col-start-1 lg:col-end-4 lg:row-start-3 lg:row-end-5 lg:pr-8 lg:pb-1">
          <p className="max-w-md text-[15px] leading-relaxed text-text/85">
            We followed <span className="text-text tnum">{fmtInt(c.pools)}</span> randomly sampled tokens from launch.
            {hour?.share != null && <> Only {fmtPct(hour.share, 1)} were still trading after one hour.</>} Paste any token to see its odds.
          </p>
          <div id="check" className="scroll-mt-28">
            <SearchBox />
            {examples.length > 0 && (
              <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                Try:
                {examples.map((e) => (
                  <Link key={e.mint} href={`/token/${e.mint}`} className="underline hover:text-text">
                    {e.label}
                  </Link>
                ))}
              </p>
            )}
          </div>
          <Link href="/methodology" className="link-arrow self-start text-sm">
            How we measure <Arrow />
          </Link>
        </div>

        {/* step under the headline */}
        <div className="paper flex flex-col justify-end p-5 lg:col-start-4 lg:col-end-6 lg:row-start-3 lg:row-end-4 lg:rounded-t-none lg:rounded-br-none">
          <p className="text-3xl tracking-tight tnum">{perHour ? fmtInt(perHour) : "—"}</p>
          <p className="text-sm text-black/60">new Solana pools launch every hour</p>
        </div>

        {/* sphere block */}
        <div className="paper flex flex-col justify-between gap-4 p-3 lg:col-start-6 lg:col-end-8 lg:row-start-2 lg:row-end-4 lg:rounded-l-none lg:rounded-br-none">
          <div className="flex aspect-square w-28 items-center justify-center rounded-[22px] bg-ink text-white lg:w-1/2">
            <DotSphere className="h-[82%] w-[82%]" />
          </div>
          <div className="px-2 pb-2">
            <p className="text-3xl tracking-tight tnum">{longestCell?.share != null ? fmtPct(longestCell.share, 1) : "—"}</p>
            <p className="text-sm text-black/60">still trading after {longest ? HORIZON_LABEL[longest.horizonHours as number] : "—"}</p>
          </div>
        </div>

        {/* small block under the sphere */}
        <div className="paper flex flex-col justify-end p-4 lg:col-start-7 lg:col-end-8 lg:row-start-4 lg:row-end-5 lg:rounded-t-none">
          <p className="text-2xl tracking-tight tnum text-[#d92d2d]">{hour?.share != null ? fmtPct(1 - hour.share, 0) : "—"}</p>
          <p className="text-xs leading-snug text-black/60">dead within the first hour</p>
        </div>

        {/* arrow tile */}
        <Link
          href="/methodology"
          aria-label="How accurate is the risk score?"
          className="paper group flex flex-col justify-between p-4 transition hover:bg-white/85 lg:col-start-8 lg:col-end-9 lg:row-start-1 lg:row-end-2 lg:mb-3 lg:ml-3"
        >
          <span className="text-xs text-black/55">{primary ? `AUC ${primary.rocAuc.toFixed(2)}` : "Accuracy"}</span>
          <Arrow className="h-9 w-9 self-end transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>

        {/* feature: survival study */}
        <div className="p-5 lg:col-start-6 lg:col-end-8 lg:row-start-1 lg:row-end-2 lg:px-6 lg:py-4">
          <p className="eyebrow">Survival study</p>
          <p className="mt-2 max-w-[24ch] text-sm leading-snug text-muted">
            {fmtInt(c.pools)} random tokens followed hour by hour, {fmtDate(c.launchedFrom)}–{fmtDate(c.launchedTo)}.
          </p>
        </div>

        {/* feature: risk score */}
        <div className="p-5 lg:col-start-8 lg:col-end-9 lg:row-start-3 lg:row-end-5 lg:px-4 lg:pt-6">
          <p className="eyebrow">Risk score</p>
          <p className="mt-2 text-sm leading-snug text-muted">
            {primary ? `Tested on ${fmtInt(primary.test.n)} later launches it never saw.` : "Accuracy published once labels are in."}
          </p>
        </div>

        {/* feature: blink */}
        <div className="p-5 lg:col-start-4 lg:col-end-6 lg:row-start-4 lg:row-end-5 lg:px-6 lg:pt-6">
          <p className="eyebrow">Solana Blink</p>
          <p className="mt-2 max-w-[24ch] text-sm leading-snug text-muted">Every check unfurls on X. Anyone can flag a rug on-chain.</p>
        </div>

      </section>

      {/* Survival curves */}
      <section className="card p-6 sm:p-8">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="eyebrow mb-3">Survival curves</p>
            <h2 className="text-2xl tracking-tight">Share of new tokens still trading, by time since launch</h2>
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
        <section className="card p-6 sm:p-8">
          <p className="eyebrow mb-3">Retention</p>
          <h2 className="text-xl tracking-tight">Tokens still listed, by age</h2>
          <p className="mb-4 text-sm text-muted">
            Pools from a single launch hour that GeckoTerminal still lists. After about a week, inactive pools are dropped — so this is a rough stand-in for 30-day survival, not a measured one.
          </p>
          <RetentionBars rows={retention.rows} />
          <Attribution inline />
        </section>
        <section className="card p-6 sm:p-8">
          <p className="eyebrow mb-3">Launch flood</p>
          <h2 className="text-xl tracking-tight">New Solana pools per hour</h2>
          <p className="mb-4 text-sm text-muted">Every pool indexed in each launch hour (UTC). The flood never stops.</p>
          <LaunchBars rows={launches.launches} />
          <Attribution inline />
        </section>
      </div>

      <section className="grid gap-4 lg:grid-cols-3">
        <Link href="/methodology" className="paper group flex min-h-52 flex-col justify-between p-6 transition hover:bg-white/90">
          <div className="flex items-start justify-between">
            <p className="text-sm text-black/55">Is the risk score any good?</p>
            <Arrow className="h-7 w-7 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div>
            <p className="text-4xl tracking-tight tnum">{primary ? `AUC ${primary.rocAuc.toFixed(2)}` : "Being measured"}</p>
            <p className="mt-1 text-sm text-black/60">
              {primary ? `Tested on ${fmtInt(primary.test.n)} later launches it never saw. Full metrics and limits.` : "Metrics appear once enough tokens have a label."}
            </p>
          </div>
        </Link>
        <Link href="/recap" className="card group flex min-h-52 flex-col justify-between p-6 transition hover:border-text">
          <div className="flex items-start justify-between">
            <p className="eyebrow">Daily recap</p>
            <Arrow className="h-7 w-7 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
          <div>
            <p className="text-3xl tracking-tight">{recap ? `${fmtPct(1 - recap.stillTradingShare, 1)} gone in 2 days` : "Yesterday’s launches"}</p>
            <p className="mt-1 text-sm text-muted">{recap ? `${fmtInt(recap.launches)} tokens launched in one day; ${fmtInt(recap.stillTrading)} still trade. Breakouts, crashes and a share card.` : "How many launched, how many already died, and the few that broke out."}</p>
          </div>
        </Link>
        <div className="card flex min-h-52 flex-col justify-between p-6">
          <p className="eyebrow">Share a check on X</p>
          <div>
            <p className="text-3xl tracking-tight">Solana Blink</p>
            <p className="mt-1 text-sm text-muted">Every token page is a Blink: the risk card unfurls in X, and anyone can flag a rug on-chain.</p>
          </div>
        </div>
      </section>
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
