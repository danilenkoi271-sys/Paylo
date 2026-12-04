// POST /poll-payments  (header x-cron-secret: <CRON_SECRET>), invoked every minute by pg_cron.
// Only pending invoices with a locked coin are checked, and only their own address. Each invoice is
// checked at most every MIN_RECHECK_SECONDS (claim_due_invoices pushes next_check_at forward), with
// exponential backoff after errors. Paid and expired invoices are never polled again.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { ChainError, findSolPayment } from "../_shared/chains/solana.ts";
import { cfg } from "../_shared/config.ts";
import { db, type InvoiceRow } from "../_shared/db.ts";
import { json, preflight, safeEqual } from "../_shared/http.ts";

const CONCURRENCY = 4;

async function processInvoice(inv: InvoiceRow): Promise<"paid" | "expired" | "pending" | "error"> {
  try {
    const match = await findSolPayment(inv);
    if (match) {
      if (!match.tolerant) {
        const { error } = await db().from("invoices").update({
          status: "paid", paid_at: new Date().toISOString(), tx_hash: match.txHash,
          amount_received_base: match.received.toString(), check_failures: 0,
        }).eq("id", inv.id).eq("status", "pending");
        // 23505 = this tx already paid another invoice (unique tx_hash): ignore it and keep waiting.
        if (!error) return "paid";
        if (error.code !== "23505") throw new Error(error.message);
      } else {
        // Slight overpayment: accepted only if no other locked, unexpired invoice waits on this address.
        // The check and the update happen atomically inside mark_paid_sole_invoice.
        const { data: done, error } = await db().rpc("mark_paid_sole_invoice", {
          p_invoice: inv.id, p_tx: match.txHash, p_received: match.received.toString(),
        });
        if (!error && done === true) return "paid";
        if (error && error.code !== "23505") throw new Error(error.message);
        console.log(`tolerant payment ${match.txHash} not applied to ${inv.id}: another invoice is waiting on the same address`);
      }
    }
    // No payment. If the lock window is over, this was the final check: expire.
    if (new Date(inv.expires_at).getTime() <= Date.now()) {
      await db().from("invoices").update({ status: "expired" }).eq("id", inv.id).eq("status", "pending");
      return "expired";
    }
    await db().from("invoices").update({ check_failures: 0 }).eq("id", inv.id).eq("status", "pending");
    return "pending";
  } catch (e) {
    const failures = inv.check_failures + 1;
    const delay = Math.min(cfg.minRecheckSeconds * 2 ** failures, cfg.maxBackoffSeconds);
    console.error(`poll ${inv.id} (${inv.chosen_coin}) failed:`, e instanceof ChainError ? e.message : (e as Error).message);
    await db().from("invoices").update({
      check_failures: failures, next_check_at: new Date(Date.now() + delay * 1000).toISOString(),
    }).eq("id", inv.id).eq("status", "pending");
    return "error";
  }
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const secret = Deno.env.get("CRON_SECRET") ?? "";
  if (secret.length < 24 || !(await safeEqual(req.headers.get("x-cron-secret") ?? "", secret))) {
    return json({ error: "unauthorized" }, 401);
  }

  // Invoices nobody ever picked a coin for just expire; no chain calls involved.
  await db().from("invoices").update({ status: "expired" })
    .eq("status", "pending").is("chosen_coin", null).lt("expires_at", new Date().toISOString());

  const deadline = Date.now() + cfg.pollBudgetSeconds * 1000;
  const totals = { claimed: 0, paid: 0, expired: 0, pending: 0, error: 0 };
  while (Date.now() < deadline) {
    const { data, error } = await db().rpc("claim_due_invoices", {
      p_limit: cfg.pollBatchSize, p_min_interval_seconds: cfg.minRecheckSeconds,
    });
    if (error) { console.error("claim failed", error.message); break; }
    const batch = (data ?? []) as InvoiceRow[];
    if (batch.length === 0) break;
    totals.claimed += batch.length;
    for (let i = 0; i < batch.length; i += CONCURRENCY) {
      const results = await Promise.all(batch.slice(i, i + CONCURRENCY).map(processInvoice));
      for (const r of results) totals[r]++;
    }
    if (batch.length < cfg.pollBatchSize) break;
  }
  return json({ ok: true, ...totals });
});
