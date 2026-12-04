// POST /merchant-api   Authorization: Bearer <Supabase Auth user JWT>
// Self-serve merchant account for the signed-in user. Body: { action, ... }
//   me             -> { merchant, addresses }
//   save           -> create or update merchant { name, success_url?, addresses }; returns api_key ONCE on create
//   rotate_key     -> new API key (old one stops working), shown once
//   test_invoice   -> { amount, currency? } creates an invoice for the checkout page, returns { invoice_id }
//   invoices       -> the 20 most recent invoices
// All writes use the service role, scoped to the merchant row owned by the verified user id.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { formatBase, parseFiatAmount } from "../_shared/amounts.ts";
import { cfg } from "../_shared/config.ts";
import { db } from "../_shared/db.ts";
import { json, preflight, readJson, sha256Hex, validSuccessUrl } from "../_shared/http.ts";
import { newApiKey, validateAddresses } from "../_shared/merchants.ts";

const KEY_NOTICE = "Copy this API key now. It is shown once and only its hash is stored.";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  // --- who is calling? verify the user's JWT with Supabase Auth ---
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return json({ error: "unauthorized" }, 401);
  const { data: u, error: uErr } = await db().auth.getUser(token);
  if (uErr || !u?.user) return json({ error: "unauthorized" }, 401);
  const userId = u.user.id;

  const body = await readJson(req);
  if (!body) return json({ error: "invalid_json" }, 400);
  const action = body.action;

  const { data: merchant, error: mErr } = await db()
    .from("merchants").select("id, name, success_url").eq("user_id", userId).maybeSingle();
  if (mErr) return json({ error: "server_error" }, 500);

  const loadAddresses = async (merchantId: string) => {
    const { data } = await db().from("merchant_addresses").select("coin, address").eq("merchant_id", merchantId);
    return Object.fromEntries((data ?? []).map((a) => [a.coin, a.address]));
  };

  switch (action) {
    case "me": {
      if (!merchant) return json({ merchant: null, addresses: {}, network: cfg.network });
      return json({ merchant: { name: merchant.name, success_url: merchant.success_url }, addresses: await loadAddresses(merchant.id), network: cfg.network });
    }

    case "save": {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (name.length < 1 || name.length > 100) return json({ error: "invalid_name" }, 400);
      let successUrl: string | null = null;
      if (typeof body.success_url === "string" && body.success_url.trim() !== "") {
        successUrl = validSuccessUrl(body.success_url.trim());
        if (!successUrl) return json({ error: "invalid_success_url", detail: "must be an https URL" }, 400);
      }
      const check = await validateAddresses(body.addresses);
      if (Object.keys(check.problems).length) return json({ error: "invalid_addresses", problems: check.problems }, 422);
      if (check.rpcError) return json({ error: "solana_rpc_unavailable", detail: check.rpcError }, 502);
      if (check.entries.length === 0) return json({ error: "invalid_addresses", problems: { addresses: "enter at least one address" } }, 422);

      let merchantId = merchant?.id;
      let apiKey: string | null = null;
      if (merchant) {
        const { error } = await db().from("merchants").update({ name, success_url: successUrl }).eq("id", merchant.id);
        if (error) return json({ error: "server_error" }, 500);
      } else {
        apiKey = newApiKey();
        const { data: created, error } = await db().from("merchants")
          .insert({ user_id: userId, name, success_url: successUrl, api_key_hash: await sha256Hex(apiKey) })
          .select("id").single();
        if (error || !created) return json({ error: "server_error" }, 500);
        merchantId = created.id;
      }

      const { error: aErr } = await db().from("merchant_addresses")
        .upsert(check.entries.map((e) => ({ merchant_id: merchantId, coin: e.coin, address: e.address })), { onConflict: "merchant_id,coin" });
      if (aErr) {
        if (!merchant) await db().from("merchants").delete().eq("id", merchantId!); // roll back a brand-new account
        return json({ error: "server_error" }, 500);
      }
      // Coins that were cleared in the form are removed (coin names are validated enum values).
      const keep = check.entries.map((e) => e.coin).join(",");
      await db().from("merchant_addresses").delete().eq("merchant_id", merchantId!).not("coin", "in", `(${keep})`);

      return json({ ok: true, created: !merchant, ...(apiKey ? { api_key: apiKey, notice: KEY_NOTICE } : {}) }, merchant ? 200 : 201);
    }

    case "rotate_key": {
      if (!merchant) return json({ error: "no_merchant" }, 404);
      const apiKey = newApiKey();
      const { error } = await db().from("merchants").update({ api_key_hash: await sha256Hex(apiKey) }).eq("id", merchant.id);
      if (error) return json({ error: "server_error" }, 500);
      return json({ api_key: apiKey, notice: KEY_NOTICE });
    }

    case "test_invoice": {
      if (!merchant) return json({ error: "no_merchant" }, 404);
      const cents = parseFiatAmount(body.amount ?? "1");
      if (cents === null) return json({ error: "invalid_amount" }, 400);
      const currency = typeof body.currency === "string" ? body.currency.toUpperCase() : "USD";
      if (!cfg.fiatCurrencies.includes(currency)) return json({ error: "unsupported_currency", supported: cfg.fiatCurrencies }, 400);
      const { data: inv, error } = await db().from("invoices").insert({
        merchant_id: merchant.id,
        fiat_amount: formatBase(cents, 2),
        fiat_currency: currency,
        order_id: "test-invoice",
        success_url: merchant.success_url,
        expires_at: new Date(Date.now() + cfg.openInvoiceMinutes * 60_000).toISOString(),
      }).select("id").single();
      if (error || !inv) return json({ error: "server_error" }, 500);
      return json({ invoice_id: inv.id }, 201);
    }

    case "invoices": {
      if (!merchant) return json({ invoices: [] });
      const { data, error } = await db().from("invoices")
        .select("id, fiat_amount, fiat_currency, status, chosen_coin, coin_amount, order_id, created_at, paid_at, tx_hash")
        .eq("merchant_id", merchant.id).order("created_at", { ascending: false }).limit(20);
      if (error) return json({ error: "server_error" }, 500);
      return json({ invoices: data });
    }

    default:
      return json({ error: "unknown_action" }, 400);
  }
});
