import { ImageResponse } from "next/og";
import { OG, OgFrame } from "@/lib/og";
import { primaryMetrics } from "@/lib/models";
import { getTokenReport } from "@/lib/token";

export async function GET(req: Request, ctx: RouteContext<"/api/og/token/[mint]">) {
  const { mint } = await ctx.params;
  const square = new URL(req.url).searchParams.get("format") === "square";
  const size = square ? { width: 1080, height: 1080 } : { width: OG.w, height: OG.h };
  const res = await getTokenReport(mint);
  const headers = { "cache-control": "public, max-age=300, s-maxage=300" };
  if (!res.ok) {
    return new ImageResponse(
      (
        <OgFrame>
          <div style={{ display: "flex", flex: 1, alignItems: "center", fontSize: 56, fontWeight: 700 }}>Token not found</div>
        </OgFrame>
      ),
      { ...size, headers },
    );
  }
  const r = res.report;
  const s = r.score?.value ?? null;
  const pm = primaryMetrics();
  const base = pm ? 1 - pm.test.deadRate : null;
  const mult = r.score && base ? r.score.aliveProb / base : null;
  const color = mult === null ? OG.muted : mult >= 1.15 ? OG.good : mult <= 0.87 ? OG.bad : OG.warn;
  const odds = mult === null ? null : mult >= 1.15 ? `${mult >= 10 ? Math.round(mult) : mult.toFixed(1)}× better odds than a typical launch` : mult <= 0.87 ? `${1 / mult >= 10 ? Math.round(1 / mult) : (1 / mult).toFixed(1)}× worse odds than a typical launch` : "About typical for a new launch";
  const flags = r.redFlags.filter((f) => f.level === "bad" || f.level === "warn").slice(0, 3);
  const oks = r.redFlags.filter((f) => f.level === "ok").slice(0, Math.max(0, 3 - flags.length));
  return new ImageResponse(
    (
      <OgFrame footer={r.score ? `Score uses only the first hour of trading · tested on later launches` : "On-chain checks from Solana + CoinGecko"}>
        <div style={{ display: "flex", flex: 1, gap: square ? 36 : 48, alignItems: square ? "stretch" : "center", flexDirection: square ? "column" : "row", justifyContent: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", width: square ? "100%" : 430 }}>
            <div style={{ display: "flex", fontSize: 58, fontWeight: 700 }}>${r.symbol.slice(0, 12)}</div>
            <div style={{ display: "flex", fontSize: 24, color: OG.muted, marginTop: 4 }}>{`${r.mint.slice(0, 6)}…${r.mint.slice(-6)} · ${r.launchpad}`}</div>
            {s !== null ? (
              <div style={{ display: "flex", flexDirection: "column", marginTop: 28 }}>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 12 }}>
                  <span style={{ fontSize: 150, fontWeight: 800, color, lineHeight: 1 }}>{s}</span>
                  <span style={{ fontSize: 40, color: OG.muted, paddingBottom: 18 }}>/100</span>
                </div>
                <div style={{ display: "flex", fontSize: 28, marginTop: 8 }}>{`${(r.score!.aliveProb * 100).toFixed(1)}% chance it's still trading after ${r.score!.horizonLabel}`}</div>
                {odds && <div style={{ display: "flex", fontSize: 26, marginTop: 6, color }}>{odds}</div>}
              </div>
            ) : (
              <div style={{ display: "flex", fontSize: 30, color: OG.muted, marginTop: 28 }}>{r.tradingNow ? "Trading now" : "Not really trading anymore"}</div>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 14 }}>
            {[...flags, ...oks].map((f) => (
              <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 16, background: OG.surface, border: `1px solid ${OG.line}`, borderRadius: 16, padding: "18px 22px", fontSize: 28 }}>
                <span style={{ display: "flex", width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", border: `2px solid ${f.level === "ok" ? OG.good : f.level === "warn" ? OG.warn : OG.bad}`, color: f.level === "ok" ? OG.good : f.level === "warn" ? OG.warn : OG.bad, fontSize: 20, fontWeight: 800 }}>
                  {f.level === "ok" ? "✓" : f.level === "warn" ? "!" : "×"}
                </span>
                <span>{f.title}</span>
              </div>
            ))}
            {r.flags.rug + r.flags.vouch > 0 && (
              <div style={{ display: "flex", fontSize: 24, color: OG.muted }}>{`Community: ${r.flags.rug} rug flags · ${r.flags.vouch} vouches (on-chain)`}</div>
            )}
          </div>
        </div>
      </OgFrame>
    ),
    { ...size, headers },
  );
}
