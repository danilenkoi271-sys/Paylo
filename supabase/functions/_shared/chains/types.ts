import type { InvoiceRow } from "../db.ts";

export interface PaymentMatch {
  txHash: string;
}

/** Thrown for transient upstream problems (HTTP errors, timeouts, RPC errors): the poller backs off. */
export class ChainError extends Error {}

export type Checker = (inv: InvoiceRow) => Promise<PaymentMatch | null>;
