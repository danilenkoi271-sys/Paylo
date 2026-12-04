import { FUNCTIONS_URL, supabase } from "./supabase";

export type Coin = "BTC" | "LTC" | "SOL" | "USDC" | "USDT";
export const COIN_FIELDS: { coin: Coin; label: string; hint: string }[] = [
  { coin: "BTC", label: "Bitcoin (BTC)", hint: "Testnet address starts with tb1… (testnet4)" },
  { coin: "LTC", label: "Litecoin (LTC)", hint: "Testnet address starts with tltc1…" },
  { coin: "SOL", label: "Solana (SOL)", hint: "Your Solana wallet address (devnet while testing)" },
  { coin: "USDC", label: "USDC on Solana", hint: "Same Solana wallet address. It needs a USDC token account first." },
  { coin: "USDT", label: "USDT on Solana", hint: "Same Solana wallet address. Not available on devnet yet." },
];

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
