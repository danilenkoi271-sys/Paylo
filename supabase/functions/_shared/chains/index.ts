import { cfg } from "../config.ts";
import { COINS } from "../coins.ts";
import type { InvoiceRow } from "../db.ts";
import { findBtcLikePayment } from "./btcLike.ts";
import { findSolPayment, findSplPayment } from "./solana.ts";
import type { PaymentMatch } from "./types.ts";

export { ChainError } from "./types.ts";

/** Look for a payment matching the invoice's locked coin, address and exact amount. */
export function findPayment(inv: InvoiceRow): Promise<PaymentMatch | null> {
  switch (COINS[inv.chosen_coin!].chain) {
    case "btc": return findBtcLikePayment(inv, cfg.btcApiUrl, cfg.btcConfirmations);
    case "ltc": return findBtcLikePayment(inv, cfg.ltcApiUrl, cfg.ltcConfirmations);
    case "sol": return findSolPayment(inv);
    case "spl": return findSplPayment(inv);
  }
}
