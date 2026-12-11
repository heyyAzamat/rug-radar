/* Shared pieces for share cards (Satori: flexbox only). */
export const OG = { w: 1200, h: 630, bg: "#000000", surface: "#0d0d0d", line: "#2a2a2a", text: "#f5f5f5", muted: "#9a9a9a", blue: "#f5f5f5", good: "#0aac23", bad: "#dc3c3d", warn: "#fbb315" };

export function OgFrame({ children, footer }: { children: React.ReactNode; footer?: string }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: OG.bg, color: OG.text, padding: "48px 56px", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 500 }}>
        <svg width="54" height="32" viewBox="0 0 40 24">
          <circle cx="12" cy="12" r="10" fill="#f5f5f5" />
          <circle cx="27" cy="12" r="9" fill="none" stroke="#f5f5f5" strokeWidth="2.5" />
          <circle cx="27" cy="12" r="3" fill="#f5f5f5" />
        </svg>
        Rug Radar
      </div>
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>{children}</div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20, color: OG.muted }}>
        <span>{footer ?? "Measured on a random sample of new Solana launches"}</span>
        <span>Data provided by CoinGecko</span>
      </div>
    </div>
  );
}
