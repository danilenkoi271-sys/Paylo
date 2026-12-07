// Thin client for the edge functions. The browser only ever sends an invoice id and a coin symbol;
// amounts, addresses and payment URIs always come back from the server.
// Public URL of the Payfi edge functions (not a secret). Hosts like Lovable may not let you set build-time
// env vars, so this default is baked in; VITE_API_BASE_URL overrides it when set.
const DEFAULT_API_BASE = "https://pewruqgbiblmaedbkkuf.supabase.co/functions/v1";
const BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || DEFAULT_API_BASE).replace(/\/+$/, "");

export type Coin = "SOL";

export interface InvoiceView {
  invoice_id: string;
  status: "pending" | "paid" | "expired";
  merchant_name: string;
  fiat_amount: string;
  fiat_currency: string;
  expires_at: string;
  available_coins: { coin: Coin; label: string }[];
  lock: { coin: Coin; label: string; amount: string; address: string; payment_uri: string } | null;
  redirect_url: string | null;
}

export class ApiError extends Error {
  constructor(public code: string, public httpStatus: number) {
    super(code);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  if (!BASE) throw new ApiError("VITE_API_BASE_URL is not set", 0);
  let res: Response;
  try {
    res = await fetch(`${BASE}/${path}`, init);
  } catch {
    throw new ApiError("network_error", 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body?.error ?? "request_failed", res.status);
  return body as T;
}

export const getInvoice = (id: string) => call<InvoiceView>(`get-invoice?id=${encodeURIComponent(id)}`);
export const getStatus = (id: string) => call<{ status: InvoiceView["status"] }>(`invoice-status?id=${encodeURIComponent(id)}`);
export const selectCoin = (id: string, coin: Coin) =>
  call<InvoiceView>("select-coin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ invoice_id: id, coin }),
  });

export type CheckResult = "paid" | "not_found_yet" | "throttled" | "chain_unavailable" | "not_checked";
export const checkPayment = (id: string) =>
  call<InvoiceView & { result: CheckResult; retry_after?: number }>("check-payment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ invoice_id: id }),
  });

export interface LinkInfo { title: string; amount: string; currency: string; business: string }
export const getLink = (id: string) => call<LinkInfo>(`payment-link?id=${encodeURIComponent(id)}`);
export const startLink = (id: string) =>
  call<{ invoice_id: string }>("payment-link", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
