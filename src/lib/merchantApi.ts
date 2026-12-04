import { FUNCTIONS_URL, supabase } from "./supabase";

export type Coin = "SOL";

export interface MerchantInfo {
  merchant: { name: string; success_url: string | null } | null;
  addresses: Partial<Record<Coin, string>>;
  network: "testnet" | "mainnet";
}

export interface InvoiceRow {
  id: string;
  fiat_amount: string;
  fiat_currency: string;
  status: "pending" | "paid" | "expired";
  chosen_coin: Coin | null;
  coin_amount: string | null;
  created_at: string;
  paid_at: string | null;
}

export class MerchantApiError extends Error {
  constructor(public code: string, public problems?: Record<string, string>, public detail?: string) {
    super(code);
  }
}

export async function merchantCall<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new MerchantApiError("not_signed_in");
  let res: Response;
  try {
    res = await fetch(`${FUNCTIONS_URL}/merchant-api`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, ...payload }),
    });
  } catch {
    throw new MerchantApiError("network_error");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new MerchantApiError(body?.error ?? "request_failed", body?.problems, body?.detail);
  return body as T;
}
