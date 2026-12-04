// Solana payment detection via JSON-RPC: getSignaturesForAddress + getTransaction (jsonParsed).
// Only the merchant's own address is queried, and only for pending invoices.
import { cfg } from "../config.ts";
import type { InvoiceRow } from "../db.ts";

export interface PaymentMatch {
  txHash: string;
}

/** Thrown for transient upstream problems (HTTP errors, timeouts, RPC errors): the poller backs off. */
export class ChainError extends Error {}

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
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

interface SigInfo { signature: string; blockTime: number | null; err: unknown }
interface ParsedTx {
  transaction: { message: { accountKeys: { pubkey: string }[] } };
  meta: { err: unknown; preBalances: number[]; postBalances: number[] } | null;
}

/** Successful signatures newer than the invoice lock (with clock-skew slack). */
async function recentSignatures(account: string, lockedAt: number): Promise<SigInfo[]> {
  const sigs = await rpc<SigInfo[]>("getSignaturesForAddress", [account, { limit: 25, commitment: "finalized" }]);
  return sigs.filter((s) => !s.err && s.blockTime !== null && s.blockTime >= lockedAt - cfg.timeSlackSeconds).slice(0, 10);
}

const getTx = (signature: string) =>
  rpc<ParsedTx | null>("getTransaction", [signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 0 }]);

/** Find a transfer to the invoice address whose lamport delta equals the locked amount exactly. */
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
