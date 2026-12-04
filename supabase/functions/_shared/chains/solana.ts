// Solana: SOL transfers and SPL tokens (USDC/USDT).
// JSON-RPC methods used: getSignaturesForAddress, getTransaction (jsonParsed), getAccountInfo.
// SPL payments are detected on the merchant's ASSOCIATED TOKEN ACCOUNT for the mint, which is
// derived from the merchant's wallet address. UNVERIFIED in this build; see verify-endpoints.
import { PublicKey } from "npm:@solana/web3.js@1.98.0";
import { cfg } from "../config.ts";
import { mintFor } from "../coins.ts";
import type { InvoiceRow } from "../db.ts";
import { ChainError, type PaymentMatch } from "./types.ts";

export const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
export const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");

export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  let res: Response;
  try {
    res = await fetch(cfg.solanaRpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (e) {
    throw new ChainError(`solana rpc fetch failed: ${(e as Error).message}`);
  }
  if (!res.ok) throw new ChainError(`solana rpc http ${res.status}`);
  const body = await res.json();
  if (body.error) throw new ChainError(`solana rpc ${method}: ${body.error.message ?? "error"}`);
  return body.result as T;
}

/** Associated token account address for (wallet, mint). */
export function deriveAta(wallet: string, mint: string): string {
  const [ata] = PublicKey.findProgramAddressSync(
    [new PublicKey(wallet).toBytes(), TOKEN_PROGRAM.toBytes(), new PublicKey(mint).toBytes()],
    ATA_PROGRAM,
  );
  return ata.toBase58();
}

/** True if the ATA exists on chain and is owned by the SPL token program. Throws ChainError on RPC failure. */
export async function ataExists(wallet: string, mint: string): Promise<boolean> {
  const ata = deriveAta(wallet, mint);
  const r = await rpc<{ value: { owner: string } | null }>("getAccountInfo", [ata, { encoding: "base64", commitment: "finalized" }]);
  return r.value !== null && r.value.owner === TOKEN_PROGRAM.toBase58();
}

interface SigInfo { signature: string; blockTime: number | null; err: unknown }
interface TokenBal { accountIndex: number; mint: string; uiTokenAmount: { amount: string } }
interface ParsedTx {
  transaction: { message: { accountKeys: { pubkey: string }[] } };
  meta: { err: unknown; preBalances: number[]; postBalances: number[]; preTokenBalances?: TokenBal[]; postTokenBalances?: TokenBal[] } | null;
}

/** Candidate signatures newer than the invoice lock, successful only. */
async function recentSignatures(account: string, lockedAt: number): Promise<SigInfo[]> {
  const sigs = await rpc<SigInfo[]>("getSignaturesForAddress", [account, { limit: 25, commitment: "finalized" }]);
  return sigs.filter((s) => !s.err && s.blockTime !== null && s.blockTime >= lockedAt - cfg.timeSlackSeconds).slice(0, 10);
}

const getTx = (signature: string) =>
  rpc<ParsedTx | null>("getTransaction", [signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 0 }]);

export async function findSolPayment(inv: InvoiceRow): Promise<PaymentMatch | null> {
  const address = inv.coin_address!;
  const expected = BigInt(inv.coin_amount_base!);
  const lockedAt = Math.floor(new Date(inv.locked_at!).getTime() / 1000);
  for (const s of await recentSignatures(address, lockedAt)) {
    const tx = await getTx(s.signature);
    if (!tx?.meta || tx.meta.err) continue;
    const i = tx.transaction.message.accountKeys.findIndex((k) => k.pubkey === address);
    if (i < 0) continue;
    const delta = BigInt(tx.meta.postBalances[i]) - BigInt(tx.meta.preBalances[i]);
    if (delta === expected) return { txHash: s.signature };
  }
  return null;
}

export async function findSplPayment(inv: InvoiceRow): Promise<PaymentMatch | null> {
  const wallet = inv.coin_address!;
  const mint = mintFor(inv.chosen_coin!);
  if (!mint) throw new ChainError(`no mint configured for ${inv.chosen_coin}`);
  const ata = deriveAta(wallet, mint);
  const expected = BigInt(inv.coin_amount_base!);
  const lockedAt = Math.floor(new Date(inv.locked_at!).getTime() / 1000);
  for (const s of await recentSignatures(ata, lockedAt)) {
    const tx = await getTx(s.signature);
    if (!tx?.meta || tx.meta.err) continue;
    const keys = tx.transaction.message.accountKeys;
    const amountFor = (list?: TokenBal[]) =>
      BigInt(list?.find((b) => b.mint === mint && keys[b.accountIndex]?.pubkey === ata)?.uiTokenAmount.amount ?? "0");
    const delta = amountFor(tx.meta.postTokenBalances) - amountFor(tx.meta.preTokenBalances);
    if (delta === expected) return { txHash: s.signature };
  }
  return null;
}
