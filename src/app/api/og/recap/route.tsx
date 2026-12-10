import { ImageResponse } from "next/og";
import { fmtChange } from "@/lib/recap";
import { latestRecap, recapByDate } from "@/lib/recaps";
import { OG, OgFrame } from "@/lib/og";

const usd = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(0)}k` : `$${v.toFixed(0)}`);

export async function GET(req: Request) {
  const date = new URL(req.url).searchParams.get("date");
  const recap = date ? recapByDate(date) : (await latestRecap()).recap;
  const headers = { "cache-control": "public, max-age=1800, s-maxage=1800" };
  if (!recap) {
    return new ImageResponse(<OgFrame><div style={{ display: "flex", fontSize: 56 }}>No recap yet</div></OgFrame>, { width: OG.w, height: OG.h, headers });
  }
  const dead = 1 - recap.stillTradingShare;
  const day = new Date(recap.window.from).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const b = recap.breakouts[0];
  const rug = recap.rugs?.[0];
  return new ImageResponse(
    (
      <OgFrame footer={`Solana launches · ${day} cohort · recap ${recap.date}`}>
        <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "center" }}>
          <div style={{ display: "flex", fontSize: 40, color: OG.muted }}>{`${recap.launches.toLocaleString("en-US")} Solana tokens launched on ${day}.`}</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 24, marginTop: 6 }}>
            <span style={{ fontSize: 170, fontWeight: 800, color: OG.bad, lineHeight: 1 }}>{`${(dead * 100).toFixed(1)}%`}</span>
          </div>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700 }}>stopped trading within two days.</div>
          <div style={{ display: "flex", gap: 20, marginTop: 34 }}>
            {b && (
              <div style={{ display: "flex", flexDirection: "column", background: OG.surface, border: `1px solid ${OG.line}`, borderRadius: 16, padding: "16px 22px", flex: 1 }}>
                <span style={{ fontSize: 22, color: OG.muted }}>Breakout</span>
                <span style={{ fontSize: 32, fontWeight: 700, color: OG.good }}>{`$${b.symbol.slice(0, 14)} · ${usd(b.volume24hUsd)}`}</span>
              </div>
            )}
            {rug && (
              <div style={{ display: "flex", flexDirection: "column", background: OG.surface, border: `1px solid ${OG.line}`, borderRadius: 16, padding: "16px 22px", flex: 1 }}>
                <span style={{ fontSize: 22, color: OG.muted }}>Biggest crash</span>
                <span style={{ fontSize: 32, fontWeight: 700, color: OG.bad }}>{`$${rug.symbol.slice(0, 14)} · ${rug.priceChange24hPct !== null ? fmtChange(rug.priceChange24hPct) : ""}`}</span>
              </div>
            )}
          </div>
        </div>
      </OgFrame>
    ),
    { width: OG.w, height: OG.h, headers },
  );
}
