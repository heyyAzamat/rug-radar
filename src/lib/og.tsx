/* Shared pieces for share cards (Satori: flexbox only). */
export const OG = { w: 1200, h: 630, bg: "#0f1012", surface: "#191919", line: "#2c2c2f", text: "#efefef", muted: "#9c9c9c", blue: "#338ced", good: "#0aac23", bad: "#dc3c3d", warn: "#fbb315" };

export function OgFrame({ children, footer }: { children: React.ReactNode; footer?: string }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: OG.bg, color: OG.text, padding: "48px 56px", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 700 }}>
        <svg width="40" height="40" viewBox="0 0 32 32">
          <circle cx="16" cy="16" r="14" fill="none" stroke="#338ced" strokeWidth="2" opacity="0.35" />
          <circle cx="16" cy="16" r="9" fill="none" stroke="#338ced" strokeWidth="2" opacity="0.6" />
          <line x1="16" y1="16" x2="28.1" y2="9" stroke="#efefef" strokeWidth="2" strokeLinecap="round" />
          <circle cx="21.5" cy="20.5" r="2.2" fill="#dc3c3d" />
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
