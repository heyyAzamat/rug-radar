"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export const SERIES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];
const AXIS = { stroke: "#6b6b6b", fontSize: 12, tickLine: false, axisLine: false } as const;
const GRID = { stroke: "#1f1f1f", strokeDasharray: "0", vertical: false } as const;
const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;

function Tip({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-line bg-surface-2 px-3 py-2 text-xs shadow-xl">{children}</div>;
}

// ---------------- Survival curves ----------------
export type SurvivalSeries = { key: string; label: string };
export type SurvivalPoint = { label: string; hours: number } & Record<string, number | null | { n: number; ci: [number, number] }>;

export function SurvivalChart({ data, series, height = 340 }: { data: SurvivalPoint[]; series: SurvivalSeries[]; height?: number }) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-hidden>
        {series.map((s, i) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 rounded" style={{ background: SERIES[i] }} />
            {s.label}
          </span>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={8} />
          <YAxis {...AXIS} tickFormatter={(v) => pct(v)} width={44} domain={[0, "auto"]} />
          <Tooltip
            cursor={{ stroke: "#5a5a5e", strokeWidth: 1 }}
            content={({ active, payload, label }) =>
              active && payload?.length ? (
                <Tip>
                  <p className="mb-1 font-medium text-text">Still trading after {label}</p>
                  {series.map((s, i) => {
                    const row = payload[0].payload as SurvivalPoint;
                    const v = row[s.key] as number | null;
                    const meta = row[`${s.key}__meta`] as { n: number; ci: [number, number] } | undefined;
                    if (v === null || v === undefined) return null;
                    return (
                      <p key={s.key} className="flex items-center gap-2 text-muted">
                        <span className="inline-block h-2 w-2 rounded-full" style={{ background: SERIES[i] }} />
                        <span className="text-text">{s.label}</span>
                        <span className="tnum ml-auto pl-3 text-text">{pct(v, 1)}</span>
                        {meta && <span className="tnum">({pct(meta.ci[0], 1)}–{pct(meta.ci[1], 1)}, n={meta.n.toLocaleString("en-US")})</span>}
                      </p>
                    );
                  })}
                </Tip>
              ) : null
            }
          />
          {series.map((s, i) => (
            <Line
              key={s.key}
              dataKey={s.key}
              stroke={SERIES[i]}
              strokeWidth={2}
              dot={{ r: 3, strokeWidth: 0, fill: SERIES[i] }}
              activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 2 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------------- Simple bars (one series) ----------------
export function BarsChart({
  data,
  x,
  y,
  height = 220,
  yFormat = (v: number) => v.toLocaleString("en-US"),
  tip,
  color = "var(--s1)",
}: {
  data: Record<string, unknown>[];
  x: string;
  y: string;
  height?: number;
  yFormat?: (v: number) => string;
  tip: (row: any) => React.ReactNode;
  color?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey={x} {...AXIS} interval="preserveStartEnd" minTickGap={24} />
        <YAxis {...AXIS} tickFormatter={yFormat} width={48} />
        <Tooltip cursor={{ fill: "#ffffff0d" }} content={({ active, payload }) => (active && payload?.length ? <Tip>{tip(payload[0].payload)}</Tip> : null)} />
        <Bar dataKey={y} fill={color} radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

// ---------------- Calibration ----------------
export function CalibrationChart({ bins }: { bins: { predicted: number; observed: number; n: number }[] }) {
  const diag = [{ predicted: 0, ideal: 0 }, { predicted: 1, ideal: 1 }];
  const lo = Math.max(0, Math.floor(Math.min(...bins.map((b) => Math.min(b.predicted, b.observed))) * 10) / 10);
  return (
    <ResponsiveContainer width="100%" height={300}>
      <ComposedChart margin={{ top: 8, right: 16, bottom: 16, left: 0 }}>
        <CartesianGrid {...GRID} vertical />
        <XAxis type="number" dataKey="predicted" domain={[lo, 1]} {...AXIS} tickFormatter={(v) => pct(v)} label={{ value: "Predicted chance of dying", position: "insideBottom", offset: -8, fill: "#9c9c9c", fontSize: 12 }} />
        <YAxis type="number" dataKey="observed" domain={[lo, 1]} {...AXIS} tickFormatter={(v) => pct(v)} width={44} />
        <Line data={diag} dataKey="ideal" stroke="#5a5a5e" strokeDasharray="4 4" dot={false} isAnimationActive={false} />
        <Scatter
          data={bins}
          fill="var(--s1)"
          shape={(p: any) => <circle cx={p.cx} cy={p.cy} r={6} fill="var(--s1)" stroke="var(--surface)" strokeWidth={2} />}
          isAnimationActive={false}
        />
        <Tooltip
          content={({ active, payload }) =>
            active && payload?.length && (payload[0].payload as any).n ? (
              <Tip>
                <p className="text-text">Predicted {pct((payload[0].payload as any).predicted, 1)}</p>
                <p className="text-muted">Actually died: {pct((payload[0].payload as any).observed, 1)}</p>
                <p className="text-muted">{(payload[0].payload as any).n} tokens</p>
              </Tip>
            ) : null
          }
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

// ---------------- ROC ----------------
export function RocChart({ points, auc }: { points: { fpr: number; tpr: number }[]; auc: number }) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <ComposedChart data={points} margin={{ top: 8, right: 16, bottom: 16, left: 0 }}>
        <CartesianGrid {...GRID} vertical />
        <XAxis type="number" dataKey="fpr" domain={[0, 1]} {...AXIS} tickFormatter={(v) => pct(v)} label={{ value: "Survivors wrongly flagged", position: "insideBottom", offset: -8, fill: "#9c9c9c", fontSize: 12 }} />
        <YAxis type="number" domain={[0, 1]} {...AXIS} tickFormatter={(v) => pct(v)} width={44} />
        <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="#5a5a5e" strokeDasharray="4 4" />
        <Area dataKey="tpr" type="stepAfter" stroke="var(--s1)" strokeWidth={2} fill="var(--s1)" fillOpacity={0.12} isAnimationActive={false} />
        <Tooltip
          content={({ active, payload }) =>
            active && payload?.length ? (
              <Tip>
                <p className="text-text">Dead tokens caught: {pct((payload[0].payload as any).tpr, 0)}</p>
                <p className="text-muted">Survivors wrongly flagged: {pct((payload[0].payload as any).fpr, 0)}</p>
                <p className="text-muted">AUC {auc.toFixed(3)}</p>
              </Tip>
            ) : null
          }
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

// ---------------- Price (token page) ----------------
export function PriceChart({ data }: { data: { t: string; close: number; volume: number }[] }) {
  return (
    <div className="space-y-1">
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="t" {...AXIS} interval="preserveStartEnd" minTickGap={40} />
          <YAxis {...AXIS} width={64} tickFormatter={(v) => (v < 0.01 ? v.toExponential(1) : `$${v.toFixed(v < 1 ? 4 : 2)}`)} domain={["auto", "auto"]} />
          <Tooltip
            cursor={{ stroke: "#5a5a5e" }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <Tip>
                  <p className="text-text">{(payload[0].payload as any).t}</p>
                  <p className="text-muted">Price ${(payload[0].payload as any).close.toPrecision(4)}</p>
                  <p className="text-muted">Volume ${Math.round((payload[0].payload as any).volume).toLocaleString("en-US")}</p>
                </Tip>
              ) : null
            }
          />
          <Line dataKey="close" stroke="var(--s1)" strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      <ResponsiveContainer width="100%" height={70}>
        <BarChart data={data} margin={{ top: 0, right: 8, bottom: 0, left: 0 }} barCategoryGap={1}>
          <XAxis dataKey="t" hide />
          <YAxis width={64} {...AXIS} tick={false} />
          <Bar dataKey="volume" fill="#3a3a3a" radius={[2, 2, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
