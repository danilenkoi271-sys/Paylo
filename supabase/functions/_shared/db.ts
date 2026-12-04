import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { COINS, paymentUri, type Coin } from "./coins.ts";
import { formatBase } from "./amounts.ts";

let client: SupabaseClient | null = null;
/** Service-role client. All writes go through edge functions; queries are parameterized by supabase-js. */
export function db(): SupabaseClient {
  if (!client) {
    client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

export interface InvoiceRow {
  id: string;
  merchant_id: string;
  fiat_amount: string | number;
  fiat_currency: string;
  order_id: string | null;
  success_url: string | null;
  status: "pending" | "paid" | "expired";
  created_at: string;
  expires_at: string;
  paid_at: string | null;
  chosen_coin: Coin | null;
  coin_amount: string | number | null;
  coin_amount_base: string | number | null;
  coin_address: string | null;
  price_used: string | number | null;
  amount_received_base: string | number | null;
  locked_at: string | null;
  tx_hash: string | null;
  next_check_at: string;
  check_failures: number;
}

/** What the public checkout page may see about one invoice. Never includes order_id or merchant data beyond the name. */
export async function invoiceView(inv: InvoiceRow) {
  const [{ data: m }, { data: addrs }] = await Promise.all([
    db().from("merchants").select("name").eq("id", inv.merchant_id).maybeSingle(),
    db().from("merchant_addresses").select("coin").eq("merchant_id", inv.merchant_id),
  ]);
  const available = (addrs ?? []).map((a) => a.coin as Coin).filter((c) => c in COINS);
  let lock = null;
  if (inv.chosen_coin && inv.coin_address && inv.coin_amount_base !== null) {
    const amount = formatBase(BigInt(inv.coin_amount_base), COINS[inv.chosen_coin].decimals);
    lock = {
      coin: inv.chosen_coin,
      label: COINS[inv.chosen_coin].label,
      amount,
      address: inv.coin_address,
      payment_uri: paymentUri(inv.coin_address, amount),
    };
  }
  let redirectUrl: string | null = null;
  if (inv.status === "paid" && inv.success_url) {
    const u = new URL(inv.success_url);
    u.searchParams.set("invoice_id", inv.id);
    redirectUrl = u.toString();
  }
  return {
    invoice_id: inv.id,
    status: inv.status,
    merchant_name: m?.name ?? "",
    fiat_amount: String(inv.fiat_amount),
    fiat_currency: inv.fiat_currency,
    expires_at: inv.expires_at,
    available_coins: available.map((c) => ({ coin: c, label: COINS[c].label })),
    lock,
    redirect_url: redirectUrl,
  };
}
