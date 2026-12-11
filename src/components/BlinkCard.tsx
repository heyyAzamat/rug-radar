"use client";

import { useEffect, useState } from "react";
import { Arrow } from "./Logo";

/**
 * Renders our own Solana Action as a Blink, right on the page — the same GET/POST the Action spec
 * defines, so it behaves like any Blink client: read the card, connect a wallet, sign the memo tx.
 */

type ActionLink = { type?: string; label: string; href: string };
type ActionGet = { icon: string; title: string; description: string; disabled?: boolean; error?: { message: string }; links?: { actions: ActionLink[] } };

type Provider = {
  isPhantom?: boolean;
  publicKey?: { toString(): string } | null;
  connect: () => Promise<{ publicKey: { toString(): string } }>;
  signAndSendTransaction: (tx: unknown) => Promise<{ signature: string } | string>;
};

function findWallet(): { name: string; provider: Provider } | null {
  const w = window as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  if (w.phantom?.solana?.isPhantom) return { name: "Phantom", provider: w.phantom.solana };
  if (w.solflare?.isSolflare) return { name: "Solflare", provider: w.solflare };
  if (w.backpack?.solana) return { name: "Backpack", provider: w.backpack.solana };
  if (w.solana?.connect) return { name: "Wallet", provider: w.solana };
  return null;
}

const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;

export function BlinkCard({ actionUrl, mint }: { actionUrl: string; mint: string }) {
  const [action, setAction] = useState<ActionGet | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [wallet, setWallet] = useState<{ name: string; provider: Provider } | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Same-origin path, so it works on previews and localhost too.
  const path = `/api/actions/token/${mint}`;

  useEffect(() => {
    let stop = false;
    fetch(path)
      .then((r) => r.json())
      .then((j: ActionGet) => !stop && setAction(j))
      .catch(() => !stop && setLoadErr(true));
    const t = setTimeout(() => !stop && setWallet(findWallet()), 300); // wallets inject after load
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [path]);

  async function connect() {
    const w = wallet ?? findWallet();
    if (!w) return;
    setWallet(w);
    const res = await w.provider.connect();
    setAccount(res.publicKey.toString());
    return res.publicKey.toString();
  }

  async function run(a: ActionLink) {
    setResult(null);
    setBusy(a.label);
    try {
      const acct = account ?? (await connect());
      if (!acct || !wallet && !findWallet()) throw new Error("Connect a Solana wallet first");
      const href = new URL(a.href, window.location.origin);
      const res = await fetch(`${path}${href.search}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account: acct }),
      });
      const j = (await res.json()) as { transaction?: string; message?: string };
      if (!res.ok || !j.transaction) throw new Error(j.message ?? "The Action didn't return a transaction");
      const { VersionedTransaction } = await import("@solana/web3.js");
      const bytes = Uint8Array.from(atob(j.transaction), (c) => c.charCodeAt(0));
      const tx = VersionedTransaction.deserialize(bytes);
      const sent = await (wallet ?? findWallet())!.provider.signAndSendTransaction(tx);
      const sig = typeof sent === "string" ? sent : sent.signature;
      setResult({ ok: true, text: j.message ?? "Sent.", sig });
    } catch (e) {
      const msg = (e as Error)?.message ?? String(e);
      setResult({ ok: false, text: /reject|cancel|declin/i.test(msg) ? "You cancelled in the wallet — nothing was sent." : msg });
    } finally {
      setBusy(null);
    }
  }

  const buttons = (action?.links?.actions ?? []).filter((a) => a.type !== "external-link");

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_1fr]">
      {/* the card, as a Blink client renders it */}
      <div className="overflow-hidden rounded-[24px] border border-line bg-surface-2">
        {action ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={action.icon} alt="" className="aspect-square w-full object-cover" />
            <div className="space-y-3 p-4">
              <p className="text-xs text-muted">{typeof window === "undefined" ? "" : window.location.host}</p>
              <p className="font-medium">{action.title}</p>
              <p className="text-sm leading-relaxed text-muted">{action.description}</p>
              {action.error && <p className="text-sm text-bad">{action.error.message}</p>}
              <div className="grid grid-cols-2 gap-2 pt-1">
                {buttons.map((a) => (
                  <button
                    key={a.href}
                    type="button"
                    disabled={!!busy || action.disabled || !wallet}
                    onClick={() => run(a)}
                    className="btn btn-solid py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy === a.label ? "Waiting for wallet…" : a.label}
                  </button>
                ))}
              </div>
              {result && (
                <p className={`text-sm ${result.ok ? "text-good" : "text-bad"}`}>
                  {result.text}{" "}
                  {result.sig && (
                    <a href={`https://solscan.io/tx/${result.sig}`} target="_blank" rel="noopener" className="underline">
                      View on Solscan
                    </a>
                  )}
                </p>
              )}
            </div>
          </>
        ) : loadErr ? (
          <p className="p-6 text-sm text-muted">Couldn&rsquo;t load the Blink right now.</p>
        ) : (
          <div className="aspect-square w-full animate-pulse bg-surface" />
        )}
      </div>

      {/* how it works + wallet */}
      <div className="flex flex-col justify-between gap-6">
        <div className="space-y-3 text-sm leading-relaxed text-muted">
          <p className="eyebrow text-text">Solana Blink</p>
          <p>
            This card is a <span className="text-text">Solana Action</span>: any Blink client reads the same endpoint and shows the same buttons. Flagging signs a memo{" "}
            <code className="text-text">rugradar:v1:rug|vouch:&lt;mint&gt;</code> from your wallet — network fee only (~0.000005 SOL), nothing is sent to anyone.
          </p>
          <p>Flags are read back from the chain and shown as the community signal above. They never change the measured score.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {account ? (
            <span className="btn cursor-default">
              <span className="h-2 w-2 rounded-full bg-good" /> {wallet?.name} {short(account)}
            </span>
          ) : wallet ? (
            <button type="button" onClick={() => connect().catch(() => {})} className="btn btn-solid">
              Connect {wallet.name}
            </button>
          ) : (
            <a href="https://phantom.com/download" target="_blank" rel="noopener" className="btn">
              Install a Solana wallet <Arrow className="h-3.5 w-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(`solana-action:${actionUrl}`);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="btn"
          >
            {copied ? "Copied" : "Copy Action link"}
          </button>
        </div>
      </div>
    </div>
  );
}
