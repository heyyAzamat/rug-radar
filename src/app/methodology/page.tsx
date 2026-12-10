import type { Metadata } from "next";
import { Attribution } from "@/components/Attribution";
import { CalibrationChart, RocChart } from "@/components/charts";
import { metrics, retention, survival } from "@/lib/data";
import { FEATURE_LABEL, type FeatureName } from "@/lib/features";
import { HORIZON_LABEL, METHOD } from "@/lib/methodology";
import { fmtDate, fmtDateTime, fmtInt, fmtPct, fmtUsd } from "@/lib/site";

export const metadata: Metadata = {
  title: "Methodology",
  description: "How Rug Radar samples Solana launches, defines a dead token, and measures its risk score — with every metric and limitation.",
};

const f3 = (v: number | null | undefined) => (v === null || v === undefined ? "—" : v.toFixed(3));

export default function Methodology() {
  const c = survival.cohort;
  const results = metrics.results as any[];
  const ok = results.filter((r) => r.status === "ok");
  const main = ok.at(-1);

  return (
    <article className="mx-auto max-w-3xl space-y-10">
      <header>
        <p className="mb-2 text-sm font-medium uppercase tracking-wider text-s1">Methodology</p>
        <h1 className="text-4xl font-semibold tracking-tight">How we measure, and how well it works</h1>
        <p className="mt-3 text-lg text-muted">
          Every number on Rug Radar comes from one reproducible pipeline: <code className="text-text">npm run collect</code> then <code className="text-text">npm run evaluate</code>. Nothing is hand-picked. If a result is weak, it is shown as weak.
        </p>
      </header>

      <Section title="1. The sample">
        <p>
          New Solana pools are found with CoinGecko&rsquo;s on-chain <em>megafilter</em>, which can list every pool launched in a given hour. For each launch hour from {fmtDate(c.launchedFrom)} to {fmtDate(c.launchedTo)} we drew random pages from that hour&rsquo;s full list — a stratified random sample, not the top movers. That gives <b>{fmtInt(c.pools)}</b> tokens. For each we downloaded its full hourly price/volume history and 5-minute candles for its first six hours.
        </p>
        <Table
          rows={Object.entries(c.families)
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => [k, fmtInt(v), fmtPct(v / c.pools, 1)])}
          head={["Launchpad / DEX", "Tokens", "Share"]}
        />
        <p>
          Why not go further back? GeckoTerminal keeps every pool in its index for about a week, then drops inactive ones (see the &ldquo;still listed&rdquo; chart: {fmtInt(retention.rows.find((r) => r.ageHours === 168)?.pools ?? 0)} pools of one launch hour at 7 days, {fmtInt(retention.rows.find((r) => r.ageHours === 192)?.pools ?? 0)} at 8 days). Sampling older launches would only find survivors and make tokens look healthier than they are. So the study covers launches from the last ~7 days, and we keep re-collecting to extend each token&rsquo;s history.
        </p>
      </Section>

      <Section title="2. What “dead” means">
        <p>A token counts as <b>still trading</b> at a given time after launch (1 hour, 1 day, 7 days…) only if, in the {METHOD.windowHours} hours that follow:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>at least <b>{fmtUsd(METHOD.minVolumeUsd)}</b> of volume traded, and</li>
          <li>its price is at least <b>{Math.round(METHOD.minCloseVsPeak * 100)}%</b> of its highest price before that time (not dumped by 90%+).</li>
        </ul>
        <p>Otherwise it&rsquo;s <b>dead</b>. A token only gets a label once that full {METHOD.windowHours}-hour window is in the past; until then it&rsquo;s left out (counted as &ldquo;censored&rdquo;), never guessed.</p>
        <p>
          We don&rsquo;t use pool liquidity to decide. On launchpads like pump.fun the bonding curve keeps reporting $1–3k of &ldquo;liquidity&rdquo; even when nobody has traded for days, which would make dead tokens look alive.
        </p>
      </Section>

      <Section title="3. Survival results">
        <Table
          head={["After", "Labelled tokens", "Still trading", "95% interval", "Not yet labelled"]}
          rows={survival.survival.map((r) => {
            const a = r.All as any;
            return [HORIZON_LABEL[r.horizonHours as number], fmtInt(a.n), a.n ? fmtPct(a.share, 2) : "—", a.n ? `${fmtPct(a.ci[0], 2)} – ${fmtPct(a.ci[1], 2)}` : "—", fmtInt(a.censored)];
          })}
        />
        <p className="text-sm text-muted">Intervals are Wilson score intervals. {fmtInt(c.noTradesAfterFirstHour)} of {fmtInt(c.pools)} tokens ({fmtPct(c.noTradesAfterFirstHour / c.pools, 1)}) had no trade at all after their first hour. Median first-hour volume: {fmtUsd(c.medianFirstHourVolumeUsd)}.</p>
      </Section>

      <Section title="4. The risk score">
        <p>
          The score is the model&rsquo;s probability that a token will be dead at a given day, times 100. It uses <b>only the first {METHOD.featureWindowMinutes} minutes</b> of a token&rsquo;s trading — data that really exists when you check a fresh launch. No later prices, no current holder lists, nothing from the future.
        </p>
        <ul className="grid gap-x-6 gap-y-1 pl-0 text-sm sm:grid-cols-2">
          {[...new Set(Object.values(FEATURE_LABEL))].map((l) => (
            <li key={l} className="text-muted">• {l}</li>
          ))}
        </ul>
        <p>
          Model: logistic regression (L2-regularised, standardised inputs). Simple on purpose — every reason shown on a token page is its exact contribution to the score.
        </p>
        <p>
          <b>Testing:</b> tokens are sorted by launch time. The model learns from the earliest {Math.round(METHOD.trainShare * 100)}% and is tested on the latest {Math.round((1 - METHOD.trainShare) * 100)}%, which it never saw. Training tokens whose label window overlaps the test period are dropped (an embargo), so no information leaks from the test set.
        </p>
      </Section>

      <Section title="5. How accurate is it?">
        {ok.length === 0 ? (
          <p className="text-muted">Not enough labelled tokens yet to test the model. This page updates when they are.</p>
        ) : (
          <>
            <Table
              head={["Predicts dead by", "Test tokens", "Dead in test", "ROC-AUC (95% CI)", "First-hour volume alone", "Brier (vs. base rate)"]}
              rows={ok.map((r) => [
                HORIZON_LABEL[r.horizonHours],
                fmtInt(r.test.n),
                fmtPct(r.test.deadRate, 1),
                `${f3(r.rocAuc)} (${f3(r.rocAucCi[0])}–${f3(r.rocAucCi[1])})`,
                f3(r.baselines.firstHourVolumeAuc),
                `${f3(r.brier)} (${f3(r.brierBaseline)})`,
              ])}
            />
            {main && (
              <>
                <p>
                  <b>Reading it honestly.</b> In the test set {fmtPct(main.test.deadRate, 1)} of tokens were dead by {HORIZON_LABEL[main.horizonHours]}. So &ldquo;accuracy&rdquo; is meaningless — saying &ldquo;dead&rdquo; every time is right {fmtPct(main.test.deadRate, 0)} of the time. What matters is ranking: an AUC of {f3(main.rocAuc)} means that if you pick one token that died and one that survived, the model gives the dead one a higher score {fmtPct(main.rocAuc, 0)} of the time (0.5 = coin flip). Using first-hour volume alone gets {f3(main.baselines.firstHourVolumeAuc)}.
                </p>
                <p>
                  The useful job is finding the rare survivors: survivors are {fmtPct(main.survivorBaseRate, 1)} of test tokens; among the tokens the model rates least risky, the precision for &ldquo;survives&rdquo; is shown below.
                </p>
                <Table
                  head={["Flag as dead if score ≥", "Dead caught (recall)", "Flagged that died (precision)", "Survivors among unflagged", "Survivors found"]}
                  rows={main.thresholds.map((t: any) => [
                    `${Math.round(t.threshold * 100)}`,
                    fmtPct(t.recall, 1),
                    fmtPct(t.precision, 1),
                    fmtPct(t.survivorPrecision, 1),
                    fmtPct(t.survivorRecall, 1),
                  ])}
                />
                <div className="grid gap-6 sm:grid-cols-2">
                  <div>
                    <h3 className="mb-1 font-medium">Calibration ({HORIZON_LABEL[main.horizonHours]})</h3>
                    <p className="mb-2 text-sm text-muted">Points on the dashed line = when the score says 80%, ~80% really died.</p>
                    <CalibrationChart bins={main.calibration} />
                  </div>
                  <div>
                    <h3 className="mb-1 font-medium">ROC curve</h3>
                    <p className="mb-2 text-sm text-muted">Higher and further left is better. Dashed = guessing.</p>
                    <RocChart points={main.roc} auc={main.rocAuc} />
                  </div>
                </div>
                <p className="text-sm text-muted">
                  Train: {fmtInt(main.train.n)} tokens launched {fmtDateTime(main.train.from)} – {fmtDateTime(main.train.to)} ({fmtInt(main.train.embargoDropped)} dropped by the embargo). Test: {fmtInt(main.test.n)} tokens launched {fmtDateTime(main.test.from)} – {fmtDateTime(main.test.to)}.
                </p>
                <details className="text-sm">
                  <summary className="cursor-pointer text-muted hover:text-text">Model weights (standardised; + pushes toward dead)</summary>
                  <Table head={["Feature", "Weight"]} rows={Object.entries(main.weights).map(([k, v]) => [FEATURE_LABEL[k as FeatureName] + ` (${k})`, (v as number).toFixed(3)])} />
                </details>
              </>
            )}
          </>
        )}
        {results.filter((r) => r.status !== "ok").map((r) => (
          <p key={r.horizonHours} className="text-sm text-muted">
            {HORIZON_LABEL[r.horizonHours]} model: {r.status} ({fmtInt(r.labelled)} labelled tokens so far).
          </p>
        ))}
      </Section>

      <Section title="6. Limitations">
        <ul className="list-disc space-y-2 pl-6">
          <li><b>Short window.</b> The unbiased sample covers about a week of launches, so 7-day results rest on fewer tokens than 1-day results. 30-day survival is <i>not</i> measured; the &ldquo;still listed after 30 days&rdquo; figure is a proxy based on GeckoTerminal&rsquo;s index, whose exact pruning rule we don&rsquo;t know.</li>
          <li><b>One week of market conditions.</b> A hot or cold week changes survival rates. Re-run the pipeline to check.</li>
          <li><b>Small launchpads have small samples.</b> Lines are only drawn where a group has at least {METHOD.minSample} labelled tokens; look at the intervals.</li>
          <li><b>The thresholds are choices.</b> {fmtUsd(METHOD.minVolumeUsd)}/day and −90% from peak are judgement calls. They live in one config file; change them and re-run, and every number follows.</li>
          <li><b>Hourly candles.</b> Windows are aligned to whole-hour candles, so a window can be off by up to an hour at its edges.</li>
          <li><b>On-chain checks and community flags</b> (mint/freeze authority, holder concentration, flags) are shown for context but not scored — we can&rsquo;t see what they were at launch for past tokens, and holder data from CoinGecko is in beta.</li>
          <li><b>Old tokens.</b> The score is built for new launches; for tokens older than two weeks we show only current activity and on-chain checks.</li>
          <li>Not financial advice. A low score is not a safety guarantee — it means the token looked like the minority that kept trading.</li>
        </ul>
      </Section>

      <footer className="space-y-1 border-t border-line pt-4 text-sm text-muted">
        <p>Data built {fmtDateTime(survival.builtAt)} · prices observed until {fmtDateTime(c.observedUntil)}.</p>
        <Attribution />
      </footer>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 leading-relaxed">
      <h2 className="text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tnum">
        <thead className="text-left text-muted">
          <tr>{head.map((h) => <th key={h} className="py-1.5 pr-4 font-normal">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line">{r.map((v, j) => <td key={j} className="py-1.5 pr-4">{v}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
