// One on-chain check for one invoice, run when the customer presses "I have paid".
import { findSolPayment } from "./chains/solana.ts";
import { db, type InvoiceRow } from "./db.ts";

/** Looks for the payment once. Returns true if the invoice was marked paid. Throws ChainError on RPC trouble. */
export async function checkOnce(inv: InvoiceRow): Promise<boolean> {
  const match = await findSolPayment(inv);
  if (!match) return false;
  if (!match.tolerant) {
    const { error } = await db().from("invoices").update({
      status: "paid", paid_at: new Date().toISOString(), tx_hash: match.txHash,
      amount_received_base: match.received.toString(), check_failures: 0,
    }).eq("id", inv.id).eq("status", "pending");
    if (!error) return true;
    if (error.code !== "23505") throw new Error(error.message); // 23505: tx already paid another invoice
    return false;
  }
  // Slight overpayment: accepted only if no other locked, unexpired invoice waits on this address (atomic in SQL).
  const { data: done, error } = await db().rpc("mark_paid_sole_invoice", {
    p_invoice: inv.id, p_tx: match.txHash, p_received: match.received.toString(),
  });
  if (!error && done === true) return true;
  if (error && error.code !== "23505") throw new Error(error.message);
  return false;
}
