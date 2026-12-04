// Pure money math, no Deno or network APIs. Everything is BigInt: no floats touch money.

export const PRICE_SCALE = 10n ** 8n; // prices are held as integers scaled by 1e8

export const ceilDiv = (a: bigint, b: bigint): bigint => (a + b - 1n) / b;

/** Parse a non-negative decimal string into an integer scaled by 10^scale. Extra digits are truncated. */
export function parseDecimal(s: string, scale: number): bigint | null {
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  return BigInt(whole) * 10n ** BigInt(scale) + BigInt(frac.padEnd(scale, "0").slice(0, scale));
}

/** Client-sent fiat amount -> integer cents. Accepts a number or string with at most 2 decimals. */
export function parseFiatAmount(v: unknown): bigint | null {
  if (typeof v !== "number" && typeof v !== "string") return null;
  const s = String(v).trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(s)) return null;
  const cents = parseDecimal(s, 2);
  if (cents === null || cents <= 0n || cents > 1_000_000_00n) return null; // max 1,000,000.00
  return cents;
}

/** fiat cents -> USD cents, rounding up. usdPerFiat is scaled by 1e8 (USD itself = PRICE_SCALE). */
export const fiatToUsdCents = (fiatCents: bigint, usdPerFiat: bigint): bigint =>
  ceilDiv(fiatCents * usdPerFiat, PRICE_SCALE);

/** USD cents -> coin base units (sats, lamports...), rounding up so the merchant is never short. */
export const usdCentsToBase = (usdCents: bigint, decimals: number, usdPerCoin: bigint): bigint =>
  ceilDiv(usdCents * 10n ** BigInt(decimals) * PRICE_SCALE, 100n * usdPerCoin);

/** Base units -> fixed-decimals string, e.g. 12345n, 8 -> "0.00012345". */
export function formatBase(base: bigint, decimals: number): string {
  const s = base.toString().padStart(decimals + 1, "0");
  const whole = s.slice(0, s.length - decimals);
  return decimals === 0 ? whole : `${whole}.${s.slice(s.length - decimals)}`;
}

/** Uniform random integer in [1, max] using crypto randomness. */
export function randomDust(max: bigint): bigint {
  const buf = new Uint32Array(2);
  crypto.getRandomValues(buf);
  const r = (BigInt(buf[0]) << 32n) | BigInt(buf[1]);
  return (r % max) + 1n;
}

/** Round up to a multiple of `step`. */
export const ceilToStep = (x: bigint, step: bigint): bigint => ceilDiv(x, step) * step;

/** Lamports -> the amount shown to customers. Multiples of 10 lamports show with 8 decimals (what we lock now);
 *  older odd amounts keep all 9 so nothing is ever rounded in the display. */
export const formatSol = (lamports: bigint): string =>
  lamports % 10n === 0n ? formatBase(lamports / 10n, 8) : formatBase(lamports, 9);
