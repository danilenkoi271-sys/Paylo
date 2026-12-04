// POST /create-invoice  (Authorization: Bearer <merchant API key>)
// Body: { amount, currency, order_id?, success_url? }  ->  { invoice_id, checkout_url }
// The client sends only an order amount in fiat; coin amounts and addresses are computed server side later.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { parseFiatAmount, formatBase } from "../_shared/amounts.ts";
import { cfg } from "../_shared/config.ts";
import { db } from "../_shared/db.ts";
import { json, preflight, readJson, safeEqual, sha256Hex, validSuccessUrl } from "../_shared/http.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!cfg.checkoutBaseUrl) return json({ error: "server_misconfigured", detail: "CHECKOUT_BASE_URL not set" }, 500);

  // --- authenticate the merchant by API key hash ---
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!/^pk_[A-Za-z0-9_-]{43}$/.test(key)) return json({ error: "unauthorized" }, 401);
  const hash = await sha256Hex(key);
  const { data: merchant, error: mErr } = await db()
    .from("merchants").select("id, success_url, api_key_hash").eq("api_key_hash", hash).maybeSingle();
  if (mErr) return json({ error: "server_error" }, 500);
  if (!merchant || !(await safeEqual(merchant.api_key_hash, hash))) return json({ error: "unauthorized" }, 401);

  // --- validate input ---
  const body = await readJson(req);
  if (!body) return json({ error: "invalid_json" }, 400);
  const cents = parseFiatAmount(body.amount);
  if (cents === null) return json({ error: "invalid_amount", detail: "positive, max 2 decimals, max 1,000,000" }, 400);
  const currency = typeof body.currency === "string" ? body.currency.toUpperCase() : "";
  if (!cfg.fiatCurrencies.includes(currency)) return json({ error: "unsupported_currency", supported: cfg.fiatCurrencies }, 400);
  const orderId = body.order_id === undefined || body.order_id === null ? null : String(body.order_id);
  if (orderId !== null && (orderId.length === 0 || orderId.length > 128)) return json({ error: "invalid_order_id" }, 400);
  let successUrl: string | null = null;
  if (body.success_url !== undefined && body.success_url !== null) {
    successUrl = validSuccessUrl(body.success_url);
    if (!successUrl) return json({ error: "invalid_success_url", detail: "must be an https URL" }, 400);
  } else if (merchant.success_url) {
    successUrl = merchant.success_url;
  }

  const expiresAt = new Date(Date.now() + cfg.openInvoiceMinutes * 60_000).toISOString();
  const { data: inv, error } = await db().from("invoices").insert({
    merchant_id: merchant.id,
    fiat_amount: formatBase(cents, 2),
    fiat_currency: currency,
    order_id: orderId,
    success_url: successUrl,
    expires_at: expiresAt,
  }).select("id").single();
  if (error || !inv) return json({ error: "server_error" }, 500);

  return json({ invoice_id: inv.id, checkout_url: `${cfg.checkoutBaseUrl}/pay/${inv.id}` }, 201);
});
