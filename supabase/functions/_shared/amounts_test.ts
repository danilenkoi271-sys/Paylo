// Run: deno test supabase/functions/_shared/amounts_test.ts
import { assertEquals } from "jsr:@std/assert@1";
import { ceilDiv, formatBase, fiatToUsdCents, parseDecimal, parseFiatAmount, PRICE_SCALE, randomDust, usdCentsToBase } from "./amounts.ts";

Deno.test("parseFiatAmount accepts valid and rejects bad input", () => {
  assertEquals(parseFiatAmount("19.99"), 1999n);
  assertEquals(parseFiatAmount(5), 500n);
  assertEquals(parseFiatAmount("0.01"), 1n);
  for (const bad of ["0", "-1", "1.234", "abc", "", "1e3", 0.1 + 0.2, null, undefined, {}, "1000000.01", "123456789"]) {
    assertEquals(parseFiatAmount(bad), null, `should reject ${String(bad)}`);
  }
});

Deno.test("parseDecimal scales and truncates", () => {
  assertEquals(parseDecimal("93000.12", 8), 9300012000000n);
  assertEquals(parseDecimal("1.123456789", 8), 112345678n);
  assertEquals(parseDecimal("1.2.3", 8), null);
});

Deno.test("USD -> BTC conversion rounds up (never short-changes merchant)", () => {
  // $100.00 at $50,000/BTC = 0.002 BTC = 200000 sat exactly
  assertEquals(usdCentsToBase(10000n, 8, 50000n * PRICE_SCALE), 200000n);
  // $0.01 at $93,000.12345678 -> 10.75 sat, rounds up to 11
  assertEquals(usdCentsToBase(1n, 8, parseDecimal("93000.12345678", 8)!), 11n);
});

Deno.test("stablecoins at 1 USD", () => {
  assertEquals(usdCentsToBase(1999n, 6, PRICE_SCALE), 19_990_000n); // $19.99 = 19.990000 USDC
});

Deno.test("EUR -> USD cents rounds up", () => {
  // 10.00 EUR at 1.0850 USD = 10.85 USD
  assertEquals(fiatToUsdCents(1000n, parseDecimal("1.085", 8)!), 1085n);
  assertEquals(fiatToUsdCents(1n, parseDecimal("1.085", 8)!), 2n); // 1.085 cents -> 2
});

Deno.test("formatBase", () => {
  assertEquals(formatBase(12345n, 8), "0.00012345");
  assertEquals(formatBase(200000n, 8), "0.00200000");
  assertEquals(formatBase(1_500_000_000n, 9), "1.500000000");
  assertEquals(formatBase(19_990_000n, 6), "19.990000");
  assertEquals(formatBase(1999n, 2), "19.99");
});

Deno.test("randomDust stays within [1, max]", () => {
  for (let i = 0; i < 2000; i++) {
    const d = randomDust(199n);
    if (d < 1n || d > 199n) throw new Error(`out of range: ${d}`);
  }
});

Deno.test("ceilDiv", () => {
  assertEquals(ceilDiv(10n, 5n), 2n);
  assertEquals(ceilDiv(11n, 5n), 3n);
});

Deno.test("amounts are rounded to 8 SOL decimals", async () => {
  const { ceilToStep, formatSol } = await import("./amounts.ts");
  const eq = (a: unknown, b: unknown) => { if (a !== b) throw new Error(`${a} !== ${b}`); };
  eq(ceilToStep(283104512n, 10n), 283104520n);
  eq(ceilToStep(283104510n, 10n), 283104510n);
  eq(formatSol(283104520n), "0.28310452");
  eq(formatSol(1_000_000_000n), "1.00000000");
  eq(formatSol(283104512n), "0.283104512"); // legacy odd amount keeps 9 digits
});
