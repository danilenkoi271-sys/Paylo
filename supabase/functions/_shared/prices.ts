import { cfg } from "./config.ts";
import { COINS, type Coin } from "./coins.ts";
import { fiatToUsdCents, parseDecimal, PRICE_SCALE, usdCentsToBase } from "./amounts.ts";

/** Binance spot ticker: GET /api/v3/ticker/price?symbol=SOLUSDT -> {"symbol":"SOLUSDT","price":"123.45000000"}.
 *  UNVERIFIED in this build; see verify-endpoints. Returns price scaled by 1e8. */
async function binancePrice(symbol: string): Promise<bigint> {
  const url = `${cfg.priceApiUrl}/api/v3/ticker/price?symbol=${encodeURIComponent(symbol)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`price api ${symbol}: http ${res.status}`);
  const body = await res.json();
  if (body?.symbol !== symbol || typeof body?.price !== "string") throw new Error(`price api ${symbol}: unexpected shape`);
  const p = parseDecimal(body.price, 8);
  if (p === null || p <= 0n) throw new Error(`price api ${symbol}: bad price`);
  return p;
}

/** USD per 1 unit of fiat, scaled 1e8. USD is 1; others use Binance <FIAT>USDT (USDT ~ USD). */
async function usdPerFiat(fiat: string): Promise<bigint> {
  return fiat === "USD" ? PRICE_SCALE : await binancePrice(`${fiat}USDT`);
}

export interface Quote {
  baseAmount: bigint; // coin base units, before dust
  usdPerCoin: bigint; // scaled 1e8 (audit)
}

/** Convert fiat cents to coin base units, server side, rounding up. Stablecoins are priced at 1 USD. */
export async function quote(fiatCents: bigint, fiatCurrency: string, coin: Coin): Promise<Quote> {
  const info = COINS[coin];
  const [fiatRate, coinPrice] = await Promise.all([
    usdPerFiat(fiatCurrency),
    info.priceSymbol ? binancePrice(info.priceSymbol) : Promise.resolve(PRICE_SCALE),
  ]);
  const usdCents = fiatToUsdCents(fiatCents, fiatRate);
  return { baseAmount: usdCentsToBase(usdCents, info.decimals, coinPrice), usdPerCoin: coinPrice };
}
