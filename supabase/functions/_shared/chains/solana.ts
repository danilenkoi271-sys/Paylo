// Solana payment detection via JSON-RPC: getSignaturesForAddress + getTransaction (jsonParsed).
// Only the merchant's own address is queried, and only for pending invoices.
import { parseDecimal, usdCentsToBase } from "../amounts.ts";
import { cfg } from "../config.ts";
import { db, type InvoiceRow } from "../db.ts";

export interface PaymentMatch {
  txHash: string;
  /** Lamports the address actually received in this transaction. */
  received: bigint;
  /** True when it was not the exact amount but within the allowed overpayment range. */
  tolerant: boolean;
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

// The public Solana RPC rate-limits hard (HTTP 429), and several invoices often wait on the same address.
// So: one signatures lookup per address is shared for a few seconds (the in-flight promise is cached too, so
// parallel invoices don't each fire their own), and finalized transactions are immutable so they are cached.
const SIG_TTL_MS = 15_000;
const sigCache = new Map<string, { at: number; p: Promise<SigInfo[]> }>();
const txCache = new Map<string, ParsedTx>();
const TX_CACHE_MAX = 500;

function signaturesFor(account: string): Promise<SigInfo[]> {
  const hit = sigCache.get(account);
  if (hit && Date.now() - hit.at < SIG_TTL_MS) return hit.p;
  const p = rpc<SigInfo[]>("getSignaturesForAddress", [account, { limit: 25, commitment: "finalized" }]);
  sigCache.set(account, { at: Date.now(), p });
  p.catch(() => { if (sigCache.get(account)?.p === p) sigCache.delete(account); });
  return p;
}

/** Successful signatures newer than the invoice lock (with clock-skew slack). */
async function recentSignatures(account: string, lockedAt: number): Promise<SigInfo[]> {
  const sigs = await signaturesFor(account);
  return sigs.filter((s) => !s.err && s.blockTime !== null && s.blockTime >= lockedAt - cfg.timeSlackSeconds).slice(0, 10);
}

async function getTx(signature: string): Promise<ParsedTx | null> {
  const cached = txCache.get(signature);
  if (cached) return cached;
  const tx = await rpc<ParsedTx | null>("getTransaction", [signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 0 }]);
  if (tx) {
    if (txCache.size >= TX_CACHE_MAX) txCache.delete(txCache.keys().next().value as string);
    txCache.set(signature, tx);
  }
  return tx;
}

export interface Candidate { sig: string; delta: bigint; blockTime: number }

/** Pure matching rule. Candidates are newest first. An exact amount always wins. Otherwise a payment that is
 *  ABOVE the expected amount by at most `tolerance` lamports counts (the earliest such payment since the lock).
 *  Anything below the expected amount never matches. */
export function pickMatch(c: Candidate[], expected: bigint, tolerance: bigint, lockedAt: number, exactSlack: number, tolSlack: number): PaymentMatch | null {
  const exact = c.find((x) => x.delta === expected && x.blockTime >= lockedAt - exactSlack);
  if (exact) return { txHash: exact.sig, received: exact.delta, tolerant: false };
  const near = c.filter((x) => x.delta > expected && x.delta <= expected + tolerance && x.blockTime >= lockedAt - tolSlack);
  const first = near[near.length - 1];
  return first ? { txHash: first.sig, received: first.delta, tolerant: true } : null;
}

/** Lamports worth `cfg.toleranceUsdCents` at the price locked on this invoice. */
export function toleranceLamports(inv: InvoiceRow): bigint {
  const price = parseDecimal(String(inv.price_used ?? ""), 8);
  if (price === null || price <= 0n) return 0n;
  return usdCentsToBase(BigInt(cfg.toleranceUsdCents), 9, price);
}

/** Find a transfer to the invoice address: the exact locked amount, or (tolerant) a small overpayment. */
export async function findSolPayment(inv: InvoiceRow): Promise<PaymentMatch | null> {
  const address = inv.coin_address!;
  const expected = BigInt(inv.coin_amount_base!);
  const lockedAt = Math.floor(new Date(inv.locked_at!).getTime() / 1000);
  const sigs = await recentSignatures(address, lockedAt);
  if (sigs.length === 0) return null;

  // Transactions that already paid some invoice can never pay another one.
  const { data: used } = await db().from("invoices").select("tx_hash").in("tx_hash", sigs.map((s) => s.signature));
  const taken = new Set((used ?? []).map((r) => r.tx_hash as string));

  const cands: Candidate[] = [];
  for (const s of sigs) {
    if (taken.has(s.signature)) continue;
    const tx = await getTx(s.signature);
    if (!tx?.meta || tx.meta.err) continue;
    const i = tx.transaction.message.accountKeys.findIndex((k) => k.pubkey === address);
    if (i < 0) continue;
    cands.push({ sig: s.signature, delta: BigInt(tx.meta.postBalances[i]) - BigInt(tx.meta.preBalances[i]), blockTime: s.blockTime! });
  }
  return pickMatch(cands, expected, toleranceLamports(inv), lockedAt, cfg.timeSlackSeconds, cfg.toleranceSlackSeconds);
}
