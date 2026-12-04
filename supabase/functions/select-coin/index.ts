// POST /select-coin  { invoice_id, coin }
// Looks up the merchant's address for the coin, fetches the price, converts server side, adds unique
// "dust", and LOCKS coin, amount and address on the invoice for LOCK_MINUTES. Nothing here comes from the client
// except the invoice id and the coin symbol. One lock per invoice: picking again returns the same lock.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { ceilToStep, formatBase, parseDecimal, randomDust } from "../_shared/amounts.ts";
import { COINS, isCoin } from "../_shared/coins.ts";
import { cfg } from "../_shared/config.ts";
import { db, invoiceView, type InvoiceRow } from "../_shared/db.ts";
import { json, preflight, readJson, UUID_RE } from "../_shared/http.ts";
import { quote } from "../_shared/prices.ts";

const MAX_DUST_RETRIES = 6;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body = await readJson(req);
  const id = typeof body?.invoice_id === "string" ? body.invoice_id : "";
  const coin = body?.coin;
  if (!UUID_RE.test(id) || !isCoin(coin)) return json({ error: "invalid_request" }, 400);

  const { data: inv, error } = await db().from("invoices").select("*").eq("id", id).maybeSingle();
  if (error) return json({ error: "server_error" }, 500);
  if (!inv) return json({ error: "not_found" }, 404);
  const row = inv as InvoiceRow;

  // Already locked: idempotent for the same coin, conflict for another.
  if (row.chosen_coin) {
    if (row.chosen_coin === coin) return json(await invoiceView(row));
    return json({ error: "coin_already_locked", coin: row.chosen_coin }, 409);
  }
  if (row.status !== "pending" || new Date(row.expires_at).getTime() <= Date.now()) {
    return json({ error: "invoice_not_payable", status: row.status }, 409);
  }

  const { data: addr } = await db().from("merchant_addresses")
    .select("address").eq("merchant_id", row.merchant_id).eq("coin", coin).maybeSingle();
  if (!addr) return json({ error: "coin_not_enabled_by_merchant" }, 400);

  const fiatCents = parseDecimal(String(row.fiat_amount), 2);
  if (fiatCents === null) return json({ error: "server_error" }, 500);
  let q;
  try {
    q = await quote(fiatCents, row.fiat_currency, coin);
  } catch (e) {
    console.error("price lookup failed", (e as Error).message);
    return json({ error: "price_unavailable", detail: "try again shortly" }, 503);
  }

  const info = COINS[coin];
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + cfg.lockMinutes * 60_000);
  // Amount and dust are both multiples of info.step (10 lamports), so the customer types 8 decimals, not 9.
  const baseRounded = ceilToStep(q.baseAmount, info.step);
  for (let attempt = 0; attempt < MAX_DUST_RETRIES; attempt++) {
    const base = baseRounded + randomDust(info.dustMax / info.step) * info.step;
    const human = formatBase(base, info.decimals); // display column; matching uses coin_amount_base
    const { data: upd, error: uErr } = await db().from("invoices").update({
      chosen_coin: coin,
      coin_amount_base: base.toString(),
      coin_amount: human,
      coin_address: addr.address,
      price_used: (Number(q.usdPerCoin) / 1e8).toFixed(8),
      locked_at: now.toISOString(),
      expires_at: lockedUntil.toISOString(),
      next_check_at: now.toISOString(),
    }).eq("id", id).eq("status", "pending").is("chosen_coin", null).select("*").maybeSingle();

    if (uErr) {
      if (uErr.code === "23505") continue; // another live invoice holds this exact amount: new dust
      console.error("lock failed", uErr.message);
      return json({ error: "server_error" }, 500);
    }
    if (upd) return json(await invoiceView(upd as InvoiceRow));
    // No row updated: someone else locked it first. Return the current state.
    const { data: cur } = await db().from("invoices").select("*").eq("id", id).single();
    if (cur?.chosen_coin === coin) return json(await invoiceView(cur as InvoiceRow));
    return json({ error: "coin_already_locked", coin: cur?.chosen_coin ?? null }, 409);
  }
  return json({ error: "busy", detail: "try again" }, 503);
});
