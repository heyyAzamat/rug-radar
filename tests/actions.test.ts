import { MEMO_PROGRAM_ID } from "@solana/actions";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { ACTION_HEADERS, buildFlagTransaction, flagMemo } from "../src/lib/actions";
import { fmtChange } from "../src/lib/recap";
import { FLAG_REFERENCE, isAddress, parseFlagMemo } from "../src/lib/solana";

const USER = new PublicKey("9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM");
const MINT = "3xwxN2SakidQcVx1mqBZuErrVoDH52wGmC3zkBXXpump";
const BLOCKHASH = "EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N";

describe("Solana Action: flag transaction", () => {
  const tx = buildFlagTransaction(USER, "rug", MINT, BLOCKHASH);

  it("is a fee-only self transfer + memo, paid by the user", () => {
    expect(tx.feePayer?.equals(USER)).toBe(true);
    expect(tx.instructions).toHaveLength(2);
    const [transfer, memo] = tx.instructions;
    expect(transfer.programId.equals(SystemProgram.programId)).toBe(true);
    // lamports = 0 (u64 LE after the 4-byte instruction index)
    expect(transfer.data.readUInt32LE(0)).toBe(2);
    expect(transfer.data.readBigUInt64LE(4)).toBe(BigInt(0));
    expect(transfer.keys[0].pubkey.equals(USER)).toBe(true);
    expect(transfer.keys[1].pubkey.equals(USER)).toBe(true);
    expect(memo.programId.toBase58()).toBe(MEMO_PROGRAM_ID);
    expect(memo.data.toString("utf8")).toBe(`rugradar:v1:rug:${MINT}`);
  });

  it("carries the read-only reference key so flags can be found on-chain", () => {
    const ref = tx.instructions[0].keys.find((k) => k.pubkey.toBase58() === FLAG_REFERENCE);
    expect(ref).toEqual({ pubkey: new PublicKey(FLAG_REFERENCE), isSigner: false, isWritable: false });
  });

  it("serializes unsigned for the wallet to sign", () => {
    const b64 = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
    expect(b64.length).toBeGreaterThan(100);
  });

  it("round-trips memos as returned by getSignaturesForAddress", () => {
    expect(parseFlagMemo(`[62] ${flagMemo("vouch", MINT)}`)).toEqual({ kind: "vouch", mint: MINT });
    expect(parseFlagMemo("hello")).toBeNull();
    expect(parseFlagMemo(null)).toBeNull();
  });

  it("sends the headers the Actions spec requires", () => {
    expect(ACTION_HEADERS["Access-Control-Allow-Origin"]).toBe("*");
    expect(ACTION_HEADERS["X-Action-Version"]).toBe("2.4");
    expect(ACTION_HEADERS["X-Blockchain-Ids"]).toBe("solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp");
  });
});

describe("helpers", () => {
  it("validates addresses", () => {
    expect(isAddress(MINT)).toBe(true);
    expect(isAddress("0xabc")).toBe(false);
    expect(() => new PublicKey(FLAG_REFERENCE)).not.toThrow();
  });
  it("formats huge price changes as multiples", () => {
    expect(fmtChange(45)).toBe("+45%");
    expect(fmtChange(-80)).toBe("−80%");
    expect(fmtChange(1100)).toBe("up 12×");
    expect(fmtChange(49_195_128)).toBe("up 492k×");
  });
});
