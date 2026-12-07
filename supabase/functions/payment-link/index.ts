// Public payment links.
//   GET  /payment-link?id=<link uuid>   -> { title, amount, currency, business }
//   POST /payment-link  { id }          -> { invoice_id }   (creates a fresh invoice for the link's fixed amount)
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { cfg } from "../_shared/config.ts";
import { db } from "../_shared/db.ts";
import { json, preflight, readJson, UUID_RE } from "../_shared/http.ts";

async function loadLink(id: string) {
  const { data } = await db().from("payment_links")
    .select("id, title, fiat_amount, fiat_currency, active, merchant_id, merchants(name, success_url)")
    .eq("id", id).maybeSingle();
  if (!data || !data.active) return null;
  const m = Array.isArray(data.merchants) ? data.merchants[0] : data.merchants;
  return { ...data, business: m?.name ?? "", success_url: m?.success_url ?? null };
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  if (req.method === "GET") {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!UUID_RE.test(id)) return json({ error: "invalid_id" }, 400);
    const l = await loadLink(id);
    if (!l) return json({ error: "not_found" }, 404);
    return json({ title: l.title, amount: l.fiat_amount, currency: l.fiat_currency, business: l.business });
  }

  if (req.method === "POST") {
    const body = await readJson(req);
    const id = typeof body?.id === "string" ? body.id : "";
    if (!UUID_RE.test(id)) return json({ error: "invalid_id" }, 400);
    const l = await loadLink(id);
    if (!l) return json({ error: "not_found" }, 404);
    // Light abuse guard: cap unpaid invoices opened from one link per minute.
    const since = new Date(Date.now() - 60_000).toISOString();
    const { count } = await db().from("invoices").select("id", { count: "exact", head: true })
      .eq("merchant_id", l.merchant_id).eq("order_id", `link:${l.id}`).gte("created_at", since);
    if ((count ?? 0) >= 20) return json({ error: "too_many_requests" }, 429);
    const { data: inv, error } = await db().from("invoices").insert({
      merchant_id: l.merchant_id,
      fiat_amount: l.fiat_amount,
      fiat_currency: l.fiat_currency,
      order_id: `link:${l.id}`,
      success_url: l.success_url,
      expires_at: new Date(Date.now() + cfg.openInvoiceMinutes * 60_000).toISOString(),
    }).select("id").single();
    if (error || !inv) return json({ error: "server_error" }, 500);
    return json({ invoice_id: inv.id }, 201);
  }

  return json({ error: "method_not_allowed" }, 405);
});
