import type { ActionGetResponse, ActionPostRequest } from "@solana/actions";
import { createPostResponse } from "@solana/actions";
import { Connection, PublicKey } from "@solana/web3.js";
import { ACTION_HEADERS, actionError, actionJson, buildFlagTransaction, type Vote } from "@/lib/actions";
import { SITE_URL } from "@/lib/site";
import { isAddress, RPC_URL } from "@/lib/solana";
import { getTokenReport } from "@/lib/token";

export const OPTIONS = () => new Response(null, { headers: ACTION_HEADERS });

export async function GET(_req: Request, ctx: RouteContext<"/api/actions/token/[mint]">) {
  const { mint } = await ctx.params;
  if (!isAddress(mint)) return actionError("Not a Solana address");
  const res = await getTokenReport(mint);
  const base = `${SITE_URL}/api/actions/token/${mint}`;
  if (!res.ok) {
    const body: ActionGetResponse = {
      type: "action",
      icon: `${SITE_URL}/api/og/token/${mint}?format=square`,
      title: "Rug Radar",
      description: res.notFound ? "No Solana trading pool found for this address." : "Couldn't load this token right now.",
      label: "Unavailable",
      disabled: true,
      error: { message: res.error },
    };
    return actionJson(body);
  }
  const r = res.report;
  const bad = r.redFlags.filter((f) => f.level === "bad").map((f) => f.title);
  const parts = [
    r.score ? `Risk ${r.score.value}/100: ${(r.score.aliveProb * 100).toFixed(1)}% chance it's still trading after ${r.score.horizonLabel} (measured model, first-hour data).` : (r.scoreNote ?? ""),
    r.score?.reasons[0] ? `Why: ${r.score.reasons[0].text.toLowerCase()}.` : "",
    bad.length ? `Red flags: ${bad.join("; ")}.` : "No on-chain red flags found.",
    `Community: ${r.flags.rug} rug flags, ${r.flags.vouch} vouches.`,
    "Flagging sends a memo transaction from your wallet (network fee only).",
  ].filter(Boolean);
  const body: ActionGetResponse = {
    type: "action",
    icon: `${SITE_URL}/api/og/token/${mint}?format=square`,
    title: `$${r.symbol} — Rug Radar ${r.score ? `risk ${r.score.value}/100` : "check"}`,
    description: parts.join(" "),
    label: "Flag",
    links: {
      actions: [
        { type: "transaction", label: "🚩 Flag as rug", href: `${base}?vote=rug` },
        { type: "transaction", label: "👍 Vouch", href: `${base}?vote=vouch` },
        { type: "external-link", label: "Full report", href: `${base}?go=report` },
      ],
    },
  };
  return actionJson(body);
}

export async function POST(req: Request, ctx: RouteContext<"/api/actions/token/[mint]">) {
  const { mint } = await ctx.params;
  if (!isAddress(mint)) return actionError("Not a Solana address");
  const url = new URL(req.url);
  if (url.searchParams.get("go") === "report") {
    return actionJson({ type: "external-link", externalLink: `${SITE_URL}/token/${mint}` });
  }
  const vote = url.searchParams.get("vote") as Vote | null;
  if (vote !== "rug" && vote !== "vouch") return actionError("vote must be rug or vouch");
  let account: PublicKey;
  try {
    const body = (await req.json()) as ActionPostRequest;
    account = new PublicKey(body.account);
  } catch {
    return actionError('Invalid "account" in request body');
  }
  try {
    const { blockhash } = await new Connection(RPC_URL(), "confirmed").getLatestBlockhash();
    const tx = buildFlagTransaction(account, vote, mint, blockhash);
    const payload = await createPostResponse({
      fields: {
        type: "transaction",
        transaction: tx,
        message: vote === "rug" ? "Thanks — your rug flag is recorded on Solana once it confirms." : "Thanks — your vouch is recorded on Solana once it confirms.",
      },
    });
    return actionJson(payload);
  } catch (e) {
    return actionError(`Couldn't build the transaction: ${(e as Error).message}`, 500);
  }
}
