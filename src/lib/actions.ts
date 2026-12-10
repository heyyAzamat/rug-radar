import { ACTIONS_CORS_HEADERS, createActionHeaders, MEMO_PROGRAM_ID } from "@solana/actions";
import { PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { FLAG_REFERENCE } from "./solana";

/** Headers every Action response must carry (CORS + X-Action-Version + X-Blockchain-Ids). */
export const ACTION_HEADERS: Record<string, string> = {
  ...ACTIONS_CORS_HEADERS,
  ...createActionHeaders({ chainId: "mainnet", actionVersion: "2.4" }),
};

export const actionJson = (body: unknown, status = 200) => Response.json(body, { status, headers: ACTION_HEADERS });
export const actionError = (message: string, status = 400) => actionJson({ message }, status);

export type Vote = "rug" | "vouch";
export const flagMemo = (vote: Vote, mint: string) => `rugradar:v1:${vote}:${mint}`;

/**
 * A flag transaction the user signs from the Blink:
 *  1. a 0-lamport transfer to themselves that also lists the Rug Radar reference key (read-only, non-signer),
 *     so every flag can be found with getSignaturesForAddress(reference) — the Solana Pay "reference" pattern;
 *  2. an SPL Memo "rugradar:v1:<rug|vouch>:<mint>" signed by the user.
 * Cost to the user: the network fee only (~0.000005 SOL). Nothing is transferred to anyone.
 */
export function buildFlagTransaction(account: PublicKey, vote: Vote, mint: string, recentBlockhash: string): Transaction {
  const transfer = SystemProgram.transfer({ fromPubkey: account, toPubkey: account, lamports: 0 });
  transfer.keys.push({ pubkey: new PublicKey(FLAG_REFERENCE), isSigner: false, isWritable: false });
  const memo = new TransactionInstruction({
    programId: new PublicKey(MEMO_PROGRAM_ID),
    keys: [{ pubkey: account, isSigner: true, isWritable: false }],
    data: Buffer.from(flagMemo(vote, mint), "utf8"),
  });
  const tx = new Transaction({ feePayer: account, recentBlockhash });
  tx.add(transfer, memo);
  return tx;
}
