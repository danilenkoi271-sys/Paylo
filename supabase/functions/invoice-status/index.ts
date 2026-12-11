// GET /invoice-status?id=<invoice uuid>
//   Public:   -> { status }
//   With the owning merchant's API key (Authorization: Bearer pk_...): -> { status, order_id, amount, currency, paid_at, tx_hash }
// A thank-you page must NOT trust ?invoice_id= alone: anyone can paste the id of another (cheaper, or already used) paid
// invoice. Merchants verify server side with their key and compare order_id and amount with the order they saved.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { db, type InvoiceRow } from "../_shared/db.ts";
import { expireIfStale } from "../_shared/expiry.ts";
import { json, preflight, safeEqual, sha256Hex, UUID_RE } from "../_shared/http.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!UUID_RE.test(id)) return json({ error: "invalid_id" }, 400);
  const { data, error } = await db().from("invoices").select("*").eq("id", id).maybeSingle();
  if (error) return json({ error: "server_error" }, 500);
  if (!data) return json({ error: "not_found" }, 404);
  const row = await expireIfStale(data as InvoiceRow);

  const auth = req.headers.get("authorization") ?? "";
  if (auth) {
    const key = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
    if (!/^pk_[A-Za-z0-9_-]{43}$/.test(key)) return json({ error: "unauthorized" }, 401);
    const hash = await sha256Hex(key);
    const { data: m } = await db().from("merchants").select("id, api_key_hash").eq("api_key_hash", hash).maybeSingle();
    if (!m || !(await safeEqual(m.api_key_hash, hash)) || m.id !== row.merchant_id) return json({ error: "forbidden" }, 403);
    return json({ status: row.status, order_id: row.order_id, amount: String(row.fiat_amount), currency: row.fiat_currency, paid_at: row.paid_at, tx_hash: row.tx_hash });
  }
  return json({ status: row.status });
});
