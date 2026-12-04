import { cfg } from "./config.ts";

export type Coin = "BTC" | "LTC" | "SOL" | "USDC" | "USDT";
export const COIN_LIST: Coin[] = ["BTC", "LTC", "SOL", "USDC", "USDT"];
export const isCoin = (v: unknown): v is Coin => typeof v === "string" && (COIN_LIST as string[]).includes(v);

export interface CoinInfo {
  label: string;
  decimals: number;
  chain: "btc" | "ltc" | "sol" | "spl";
  /** Binance symbol quoted in USDT, or null for stablecoins priced at 1 USD. */
  priceSymbol: string | null;
  /** Max random "dust" (in base units) added to the amount so concurrent invoices to the
   *  same address stay distinguishable. Kept tiny: 199 sat ~ $0.2 at $100k/BTC, 99999 lamports ~ $0.01. */
  dustMax: bigint;
}

export const COINS: Record<Coin, CoinInfo> = {
  BTC: { label: "Bitcoin", decimals: 8, chain: "btc", priceSymbol: "BTCUSDT", dustMax: 199n },
  LTC: { label: "Litecoin", decimals: 8, chain: "ltc", priceSymbol: "LTCUSDT", dustMax: 9999n },
  SOL: { label: "Solana", decimals: 9, chain: "sol", priceSymbol: "SOLUSDT", dustMax: 99999n },
  USDC: { label: "USDC (Solana)", decimals: 6, chain: "spl", priceSymbol: null, dustMax: 9999n },
  USDT: { label: "USDT (Solana)", decimals: 6, chain: "spl", priceSymbol: null, dustMax: 9999n },
};

export function mintFor(coin: Coin): string | null {
  if (coin === "USDC") return cfg.usdcMint || null;
  if (coin === "USDT") return cfg.usdtMint || null;
  return null;
}

/** A coin can be offered at checkout only if its chain config is usable. */
export const coinSupported = (coin: Coin): boolean =>
  COINS[coin].chain !== "spl" || mintFor(coin) !== null;

/** Wallet-scannable payment URI. Built server side so the client never composes address or amount. */
export function paymentUri(coin: Coin, address: string, amount: string): string {
  const q = `amount=${encodeURIComponent(amount)}`;
  switch (coin) {
    case "BTC": return `bitcoin:${address}?${q}`;
    case "LTC": return `litecoin:${address}?${q}`;
    case "SOL": return `solana:${address}?${q}`;
    default: return `solana:${address}?${q}&spl-token=${encodeURIComponent(mintFor(coin) ?? "")}`;
  }
}

// Basic format checks only (no checksum verification): see README "Before going live".
const BTC_RE = cfg.network === "mainnet"
  ? /^(bc1[a-z0-9]{25,87}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/
  : /^(tb1[a-z0-9]{25,87}|[mn2][a-km-zA-HJ-NP-Z1-9]{25,34})$/;
const LTC_RE = cfg.network === "mainnet"
  ? /^(ltc1[a-z0-9]{25,87}|[LM3][a-km-zA-HJ-NP-Z1-9]{25,34})$/
  : /^(tltc1[a-z0-9]{25,87}|[mn2][a-km-zA-HJ-NP-Z1-9]{25,34})$/;
const SOL_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function addressLooksValid(coin: Coin, address: string): boolean {
  if (coin === "BTC") return BTC_RE.test(address);
  if (coin === "LTC") return LTC_RE.test(address);
  return SOL_RE.test(address);
}
