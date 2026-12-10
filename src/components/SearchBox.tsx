"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function SearchBox({ compact = false, autoFocus = false }: { compact?: boolean; autoFocus?: boolean }) {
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
          placeholder={compact ? "Check a token or wallet" : "Paste a token mint, pool or wallet address"}
          aria-label="Solana token mint or pool address"
          spellCheck={false}
          className={`w-full rounded-xl border border-line bg-surface px-3 font-mono text-sm placeholder:font-sans placeholder:text-muted focus:border-s1 focus:outline-none ${compact ? "py-1.5" : "py-3"}`}
        />
        {!compact && (
          <button type="submit" className="rounded-xl bg-s1 px-5 font-medium text-white hover:brightness-110">
            Check
          </button>
        )}
      </div>
      {err && <p className="mt-1 text-xs text-bad">{err}</p>}
    </form>
  );
}
