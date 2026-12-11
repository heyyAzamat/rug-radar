"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Arrow } from "./Logo";

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function SearchBox({ compact = false, autoFocus = false, tone = "dark" }: { compact?: boolean; autoFocus?: boolean; tone?: "dark" | "paper" }) {
  const router = useRouter();
  const [v, setV] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const s = v.trim().replace(/^.*\/(?=[1-9A-HJ-NP-Za-km-z]{32,44}$)/, "");
        if (!ADDR.test(s)) return setErr("Paste a Solana token, pool or wallet address");
        setErr(null);
        router.push(`/token/${s}`);
      }}
      className="w-full"
    >
      <div className="flex gap-2">
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          autoFocus={autoFocus}
          placeholder={compact ? "Check a token or wallet" : "Paste a token, pool or wallet"}
          aria-label="Solana token mint or pool address"
          spellCheck={false}
          className={`w-full rounded-full border px-4 font-mono text-sm placeholder:font-sans focus:outline-none ${tone === "paper" ? "border-black/15 bg-white text-ink placeholder:text-black/45 focus:border-black" : "border-line bg-transparent placeholder:text-muted focus:border-text"} ${compact ? "py-1.5" : "py-3"}`}
        />
        {!compact && (
          <button type="submit" className={`inline-flex shrink-0 items-center gap-2 rounded-full px-5 font-medium transition ${tone === "paper" ? "bg-ink text-white hover:bg-black/80" : "bg-paper text-ink hover:bg-white/85"}`}>
            Check <Arrow />
          </button>
        )}
      </div>
      {err && <p className="mt-1 text-xs text-bad">{err}</p>}
    </form>
  );
}
