// All external endpoints and tunables live here and are overridable with edge function
// secrets, so a keyed provider can be swapped in later without a code change.
// Every default below is UNVERIFIED (built without network access); run the
// verify-endpoints function and check the README before relying on any of them.

const env = (k: string, d = ""): string => Deno.env.get(k) ?? d;
const int = (k: string, d: number): number => {
  const n = Number(env(k));
  return Number.isFinite(n) && n > 0 ? n : d;
};
const trimSlash = (s: string) => s.replace(/\/+$/, "");

export type Network = "testnet" | "mainnet";
const network: Network = env("NETWORK", "testnet") === "mainnet" ? "mainnet" : "testnet";
const main = network === "mainnet";

export const MAINNET_USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const MAINNET_USDT_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
// Circle's devnet USDC. There is no official devnet USDT: set USDT_MINT to a mint you
// created yourself for testing.
export const DEVNET_USDC_MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";

export const cfg = {
  network,
  // Price feed (Binance spot). Path /api/v3/ticker/price?symbol=XXXUSDT is appended.
  priceApiUrl: trimSlash(env("PRICE_API_URL", "https://api.binance.com")),
  // mempool.space-compatible explorers (GET /address/:a/txs, /blocks/tip/height).
  btcApiUrl: trimSlash(env("BTC_API_URL", main ? "https://mempool.space/api" : "https://mempool.space/testnet4/api")),
  ltcApiUrl: trimSlash(env("LTC_API_URL", main ? "https://litecoinspace.org/api" : "https://litecoinspace.org/testnet/api")),
  solanaRpcUrl: trimSlash(env("SOLANA_RPC_URL", main ? "https://api.mainnet-beta.solana.com" : "https://api.devnet.solana.com")),
  usdcMint: env("USDC_MINT", main ? MAINNET_USDC_MINT : DEVNET_USDC_MINT),
  // Empty on testnet unless you set one: USDT is then disabled for payment.
  usdtMint: env("USDT_MINT", main ? MAINNET_USDT_MINT : ""),

  checkoutBaseUrl: trimSlash(env("CHECKOUT_BASE_URL")),
  allowedOrigin: env("ALLOWED_ORIGIN", "*"),

  lockMinutes: int("LOCK_MINUTES", 15), // price lock after the customer picks a coin
  openInvoiceMinutes: int("OPEN_INVOICE_MINUTES", 60), // lifetime before a coin is chosen
  minRecheckSeconds: int("MIN_RECHECK_SECONDS", 20), // per-invoice poll floor (spec: 15-30 s)
  maxBackoffSeconds: int("MAX_BACKOFF_SECONDS", 300),
  pollBatchSize: int("POLL_BATCH_SIZE", 20),
  pollBudgetSeconds: int("POLL_BUDGET_SECONDS", 50),
  btcConfirmations: int("BTC_CONFIRMATIONS", 1),
  ltcConfirmations: int("LTC_CONFIRMATIONS", 1),
  // Accept explorer/RPC block times this many seconds before locked_at (clock skew).
  timeSlackSeconds: int("TIME_SLACK_SECONDS", 3600),
  fiatCurrencies: env("FIAT_CURRENCIES", "USD,EUR,GBP").split(",").map((s) => s.trim()).filter(Boolean),
};
