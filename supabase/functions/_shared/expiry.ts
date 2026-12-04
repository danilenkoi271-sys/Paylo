// There is no background poller any more, so expiry is applied lazily whenever an invoice is read.
import { cfg } from "./config.ts";
import { db, type InvoiceRow } from "./db.ts";

/** True once a pending invoice is past expires_at plus the grace window. */
export const isStale = (inv: InvoiceRow): boolean =>
  inv.status === "pending" && new Date(inv.expires_at).getTime() + cfg.checkGraceSeconds * 1000 <= Date.now();

/** Marks a stale pending invoice expired (in the DB) and returns the row as it now stands. */
export async function expireIfStale(inv: InvoiceRow): Promise<InvoiceRow> {
  if (!isStale(inv)) return inv;
  await db().from("invoices").update({ status: "expired" }).eq("id", inv.id).eq("status", "pending");
  return { ...inv, status: "expired" };
}
