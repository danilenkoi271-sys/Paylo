// Bitcoin and Litecoin via mempool.space-compatible explorers (litecoinspace.org runs the same software).
//   GET {base}/address/{addr}/txs        -> mempool txs + most recent confirmed txs (~25)
//   GET {base}/blocks/tip/height         -> number (only fetched when >1 confirmation is required)
// UNVERIFIED in this build; see verify-endpoints and the README.
import { cfg } from "../config.ts";
import type { InvoiceRow } from "../db.ts";
import { ChainError, type PaymentMatch } from "./types.ts";

interface Vout { scriptpubkey_address?: string; value: number }
interface Tx { txid: string; vout: Vout[]; status: { confirmed: boolean; block_height?: number; block_time?: number } }

async function getJson(url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  } catch (e) {
    throw new ChainError(`explorer fetch failed: ${(e as Error).message}`);
  }
  if (!res.ok) throw new ChainError(`explorer http ${res.status}`);
  return res.json();
}

export async function findBtcLikePayment(
  inv: InvoiceRow,
  base: string,
  requiredConfirmations: number,
): Promise<PaymentMatch | null> {
  const address = inv.coin_address!;
  const expected = BigInt(inv.coin_amount_base!);
  const lockedAt = Math.floor(new Date(inv.locked_at!).getTime() / 1000);

  const txs = (await getJson(`${base}/address/${encodeURIComponent(address)}/txs`)) as Tx[];
  if (!Array.isArray(txs)) throw new ChainError("explorer: unexpected response shape");

  let tip: number | null = null;
  for (const tx of txs) {
    if (!Array.isArray(tx?.vout) || typeof tx?.txid !== "string") continue;
    // Sum everything paid to our address in this tx (a tx can have several outputs to it).
    const received = tx.vout
      .filter((o) => o.scriptpubkey_address === address)
      .reduce((s, o) => s + BigInt(o.value), 0n);
    if (received !== expected) continue; // exact match only: the dust suffix identifies the invoice

    const st = tx.status;
    if (st?.confirmed) {
      if (st.block_time !== undefined && st.block_time < lockedAt - cfg.timeSlackSeconds) continue; // older than the invoice
      if (requiredConfirmations > 1) {
        tip ??= Number(await getJson(`${base}/blocks/tip/height`));
        if (!Number.isFinite(tip) || tip - (st.block_height ?? tip) + 1 < requiredConfirmations) continue;
      }
      return { txHash: tx.txid };
    }
    // Unconfirmed (mempool) tx: only acceptable if zero confirmations are required.
    if (requiredConfirmations <= 0) return { txHash: tx.txid };
  }
  return null;
}
