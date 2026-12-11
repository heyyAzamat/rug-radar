"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { RecapToken } from "@/lib/recap";

const POLL_MS = 15_000;

function useNow(every = 1000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, every);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [every]);
  return now;
}

function ago(iso: string | null, now: number | null) {
  if (!iso || now === null) return "";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

const usd = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}k` : `$${v.toFixed(0)}`);

export function LiveDot({ className = "" }: { className?: string }) {
  return (
    <span className={`relative inline-flex h-2.5 w-2.5 ${className}`} aria-hidden>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-bad opacity-70" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-bad" />
    </span>
  );
}

/** "LIVE · updated 12m 04s ago" — ticks every second. */
export function LiveBadge({ since }: { since: string }) {
  const now = useNow();
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs">
      <LiveDot />
      <span className="font-medium tracking-wide">LIVE</span>
      <span className="text-muted tnum">updated {ago(since, now) || "just now"}</span>
    </span>
  );
}

/** Animates a number from 0 on first paint. */
export function CountUp({ value, format = "int", decimals = 1, className = "" }: { value: number; format?: "int" | "pct"; decimals?: number; className?: string }) {
  const [v, setV] = useState(value);
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    ran.current = true;
    const t0 = performance.now();
    const dur = 1400;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      setV(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  const text = format === "pct" ? `${(v * 100).toFixed(decimals)}%` : Math.round(v).toLocaleString("en-US");
  return <span className={`tnum ${className}`}>{text}</span>;
}

/** Estimated launches since the page was opened, at the measured hourly rate. */
export function SinceOpened({ perHour }: { perHour: number }) {
  const [t0] = useState(() => Date.now());
  const now = useNow(250);
  const n = now === null ? 0 : Math.floor(((now - t0) / 3600e3) * perHour);
  return (
    <div>
      <p className="text-5xl tracking-tight tnum">{n.toLocaleString("en-US")}</p>
      <p className="mt-1 text-sm text-black/60">
        new Solana pools since you opened this page — at the measured rate of {Math.round(perHour).toLocaleString("en-US")} an hour (≈ one every {(3600 / perHour).toFixed(1)} s)
      </p>
    </div>
  );
}

type Row = RecapToken & { seenAt: number };

/** Newest Solana pools, polled every 15 s; new arrivals slide in. */
export function LiveLaunches() {
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [nextAt, setNextAt] = useState(0);
  const seen = useRef(new Set<string>());
  const first = useRef(true);
  const now = useNow();

  useEffect(() => {
    let stop = false;
    async function load() {
      try {
        const res = await fetch("/api/live/new-pools", { cache: "no-store" });
        const j = (await res.json()) as { pools: RecapToken[] };
        if (stop) return;
        if (!res.ok || !j.pools.length) throw new Error();
        const t = Date.now();
        const fresh = j.pools.filter((p) => !seen.current.has(p.pool));
        fresh.forEach((p) => seen.current.add(p.pool));
        const stamp = first.current ? 0 : t;
        first.current = false;
        setRows((old) => {
          const add = fresh.map((p) => ({ ...p, seenAt: stamp }));
          return [...add, ...old].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "")).slice(0, 10);
        });
        setStatus("ok");
      } catch {
        if (!stop) setStatus((s) => (s === "ok" ? "ok" : "error"));
      }
      setNextAt(Date.now() + POLL_MS);
    }
    load();
    const id = setInterval(load, POLL_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, []);

  const left = now === null || !nextAt ? POLL_MS / 1000 : Math.max(0, Math.ceil((nextAt - now) / 1000));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2.5 text-sm font-medium">
          <LiveDot /> Launching on Solana right now
        </p>
        <p className="flex items-center gap-2 text-xs text-muted tnum">
          <svg viewBox="0 0 20 20" className="h-4 w-4 -rotate-90" aria-hidden>
            <circle cx="10" cy="10" r="8" fill="none" stroke="var(--line)" strokeWidth="2" />
            <circle
              cx="10"
              cy="10"
              r="8"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray={50.27}
              strokeDashoffset={50.27 * (left / (POLL_MS / 1000))}
              style={{ transition: "stroke-dashoffset 1s linear" }}
            />
          </svg>
          refresh in {left}s
        </p>
      </div>
      {status === "loading" && rows.length === 0 && (
        <ul className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <li key={i} className="h-11 animate-pulse rounded-2xl bg-surface-2" />
          ))}
        </ul>
      )}
      {status === "error" && rows.length === 0 && <p className="text-sm text-muted">Live feed unavailable right now.</p>}
      <ul className="space-y-1.5">
        {rows.map((p) => {
          const isNew = p.seenAt > 0 && now !== null && now - p.seenAt < 6000;
          return (
            <li
              key={p.pool}
              className={`live-row grid grid-cols-[1fr_auto] items-center gap-x-4 rounded-2xl border px-4 py-2.5 text-sm sm:grid-cols-[minmax(0,1.4fr)_1fr_auto_auto] ${isNew ? "live-new border-text" : "border-line"}`}
            >
              <span className="flex min-w-0 items-center gap-2">
                {p.mint ? (
                  <Link href={`/token/${p.mint}`} className="truncate font-medium hover:underline">
                    ${p.symbol.replace(/^\$+/, "")}
                  </Link>
                ) : (
                  <span className="truncate font-medium">${p.symbol.replace(/^\$+/, "")}</span>
                )}
                {isNew && <span className="rounded-full bg-paper px-1.5 text-[10px] font-medium text-ink">NEW</span>}
              </span>
              <span className="hidden truncate text-muted sm:block">{p.dex}</span>
              <span className="hidden text-right text-muted tnum sm:block">{usd(p.volume24hUsd)}</span>
              <span className="w-24 text-right text-muted tnum">{ago(p.createdAt, now)}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-muted">Newest pools indexed by GeckoTerminal. Most will be gone within the hour — that&rsquo;s the point of this page.</p>
    </div>
  );
}
