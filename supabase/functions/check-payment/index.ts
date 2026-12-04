// POST /check-payment  { invoice_id }   -- the checkout's "I have paid" button.
// Runs exactly ONE on-chain check per call (no background polling anywhere). A per-invoice throttle
// (CHECK_THROTTLE_SECONDS) is enforced in the database so the button cannot be used to hammer the RPC.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { ChainError } from "../_shared/chains/solana.ts";
import { cfg } from "../_shared/config.ts";
import { db, invoiceView, type InvoiceRow } from "../_shared/db.ts";
import { expireIfStale } from "../_shared/expiry.ts";
import { json, preflight, readJson, UUID_RE } from "../_shared/http.ts";
import { checkOnce } from "../_shared/settle.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body = await readJson(req);
  const id = typeof body?.invoice_id === "string" ? body.invoice_id : "";
  if (!UUID_RE.test(id)) return json({ error: "invalid_request" }, 400);

  const { data, error } = await db().from("invoices").select("*").eq("id", id).maybeSingle();
  if (error) return json({ error: "server_error" }, 500);
  if (!data) return json({ error: "not_found" }, 404);
  const inv = await expireIfStale(data as InvoiceRow);
  const view = async (extra: Record<string, unknown>) => json({ ...(await invoiceView(inv)), ...extra });

  if (inv.status !== "pending" || !inv.chosen_coin) return view({ result: inv.status === "paid" ? "paid" : "not_checked" });

  // Atomic throttle: only one caller wins the right to check inside each window.
  const now = new Date();
  const { data: claimed } = await db().from("invoices")
    .update({ next_check_at: new Date(now.getTime() + cfg.checkThrottleSeconds * 1000).toISOString() })
    .eq("id", id).eq("status", "pending").lte("next_check_at", now.toISOString()).select("*").maybeSingle();
  if (!claimed) return view({ result: "throttled", retry_after: cfg.checkThrottleSeconds });

  try {
    const paid = await checkOnce(claimed as InvoiceRow);
    if (paid) {
      const { data: fresh } = await db().from("invoices").select("*").eq("id", id).single();
      return json({ ...(await invoiceView(fresh as InvoiceRow)), result: "paid" });
    }
    return view({ result: "not_found_yet" });
  } catch (e) {
    console.error(`check ${id} failed:`, e instanceof ChainError ? e.message : (e as Error).message);
    return view({ result: "chain_unavailable" });
  }
});
