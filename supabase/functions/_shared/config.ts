// Payfi is a Solana-only processor. Endpoints and tunables are overridable with edge function
// secrets, so a keyed provider can be swapped in later without a code change.

const env = (k: string, d = ""): string => Deno.env.get(k) ?? d;
const int = (k: string, d: number): number => {
  const n = Number(env(k));
  return Number.isFinite(n) && n > 0 ? n : d;
};
const trimSlash = (s: string) => s.replace(/\/+$/, "");

export type Network = "testnet" | "mainnet";
// NETWORK=mainnet uses Solana mainnet-beta; anything else uses devnet.
const network: Network = env("NETWORK", "testnet") === "mainnet" ? "mainnet" : "testnet";
const main = network === "mainnet";

export const cfg = {
  network,
  // Price feed (Binance spot). Path /api/v3/ticker/price?symbol=XXXUSDT is appended.
  priceApiUrl: trimSlash(env("PRICE_API_URL", "https://api.binance.com")),
  solanaRpcUrl: trimSlash(env("SOLANA_RPC_URL", main ? "https://api.mainnet-beta.solana.com" : "https://api.devnet.solana.com")),

  checkoutBaseUrl: trimSlash(env("CHECKOUT_BASE_URL")),
  allowedOrigin: env("ALLOWED_ORIGIN", "*"),

  lockMinutes: int("LOCK_MINUTES", 15), // price lock after the customer starts a payment
  openInvoiceMinutes: int("OPEN_INVOICE_MINUTES", 60), // lifetime before a payment is started
  minRecheckSeconds: int("MIN_RECHECK_SECONDS", 20), // per-invoice poll floor (15-30 s)
  maxBackoffSeconds: int("MAX_BACKOFF_SECONDS", 300),
  pollBatchSize: int("POLL_BATCH_SIZE", 20),
  pollBudgetSeconds: int("POLL_BUDGET_SECONDS", 50),
  // Accept RPC block times this many seconds before locked_at (clock skew only). The address is shown to the customer
  // only AFTER the lock, so a legitimate payment can never predate it. A long window would let an older payment of
  // the same exact amount (to the same wallet) be credited to a new invoice.
  timeSlackSeconds: int("TIME_SLACK_SECONDS", 180),
  // A payment up to this many USD cents ABOVE the locked amount is accepted, but only if no other invoice is
  // waiting on the same address (see mark_paid_sole_invoice). Underpayments are never accepted.
  toleranceUsdCents: int("TOLERANCE_USD_CENTS", 10),
  // Tolerant matches must be this recent relative to the lock (seconds), tighter than timeSlackSeconds.
  toleranceSlackSeconds: int("TOLERANCE_SLACK_SECONDS", 120),
  // "I have paid" button: one on-chain check per click, at most one per invoice every N seconds (server enforced).
  checkThrottleSeconds: int("CHECK_THROTTLE_SECONDS", 10),
  // Pending invoices stay checkable this long after expires_at (customer paid near the end), then expire lazily.
  checkGraceSeconds: int("CHECK_GRACE_SECONDS", 600),
  fiatCurrencies: env("FIAT_CURRENCIES", "USD,EUR,GBP").split(",").map((s) => s.trim()).filter(Boolean),
};
