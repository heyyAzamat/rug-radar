"use client";

import { BarsChart } from "./charts";

export function RetentionBars({ rows }: { rows: { ageHours: number; pools: number }[] }) {
  const data = rows.map((r) => ({ ...r, label: r.ageHours % 24 === 0 ? `${r.ageHours / 24}d` : `${r.ageHours}h` }));
  return (
    <BarsChart
      data={data}
      x="label"
      y="pools"
      tip={(r) => (
        <>
          <p className="text-text">Launched {r.label} ago</p>
          <p className="text-muted">{r.pools.toLocaleString("en-US")} pools of that launch hour still listed</p>
        </>
      )}
    />
  );
}
