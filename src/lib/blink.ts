import { SITE_URL } from "./site";

/** The Action endpoint for a token. */
export const actionUrl = (mint: string) => `${SITE_URL}/api/actions/token/${mint}`;

/** Interstitial blink link that works for anyone (dial.to renders the Action). */
export const blinkUrl = (mint: string) => `https://dial.to/?action=${encodeURIComponent(`solana-action:${actionUrl(mint)}`)}`;

export function shareOnXUrl(pageUrl: string, r: { symbol: string; score: { value: number; aliveProb: number; horizonLabel: string } | null }) {
  const text = r.score
    ? `$${r.symbol}: ${(r.score.aliveProb * 100).toFixed(1)}% chance it's still trading after ${r.score.horizonLabel}, per Rug Radar's measured model (risk ${r.score.value}/100).`
    : `Checked $${r.symbol} on Rug Radar.`;
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(pageUrl)}`;
}
