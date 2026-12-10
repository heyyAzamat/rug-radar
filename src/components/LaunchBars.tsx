"use client";

import { BarsChart } from "./charts";

export function LaunchBars({ rows }: { rows: { hour: string; pools: number }[] }) {
  const data = rows.map((l) => ({
    ...l,
    label: new Date(l.hour).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", hour12: false, timeZone: "UTC" }),
  }));
  return (
    <BarsChart
      data={data}
      x="label"
      y="pools"
      tip={(r) => (
        <>
          <p className="text-text">{r.label}:00 UTC</p>
          <p className="text-muted">{r.pools.toLocaleString("en-US")} new pools</p>
        </>
      )}
    />
  );
}
