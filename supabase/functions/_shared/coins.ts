// Payfi accepts SOL only. The Coin type stays a union so adding a coin later is a local change.
export type Coin = "SOL";
export const COIN_LIST: Coin[] = ["SOL"];
export const isCoin = (v: unknown): v is Coin => v === "SOL";

export interface CoinInfo {
  label: string;
  decimals: number;
  /** Binance symbol quoted in USDT. */
  priceSymbol: string;
  /** Max random "dust" (lamports) added to the amount so concurrent invoices to the same address stay
   *  distinguishable. 99,999 lamports is about $0.007 at $65/SOL. */
  dustMax: bigint;
  /** Locked amounts are always a multiple of this many base units, so they show with one digit fewer
   *  (SOL: 8 decimals, which exchanges like Kraken accept for withdrawals). */
  step: bigint;
}

export const COINS: Record<Coin, CoinInfo> = {
  SOL: { label: "Solana", decimals: 9, priceSymbol: "SOLUSDT", dustMax: 99999n, step: 10n },
};

/** Wallet-scannable Solana Pay URI. Built server side so the client never composes address or amount. */
export const paymentUri = (address: string, amount: string): string =>
  `solana:${address}?amount=${encodeURIComponent(amount)}`;

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** A Solana address is base58 text that decodes to exactly 32 bytes. */
export function isSolanaAddress(a: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return false;
  let n = 0n;
  for (const c of a) n = n * 58n + BigInt(B58.indexOf(c));
  let zeros = 0;
  for (const c of a) { if (c === "1") zeros++; else break; }
  const hex = n === 0n ? "" : n.toString(16);
  return Math.ceil(hex.length / 2) + zeros === 32;
}
