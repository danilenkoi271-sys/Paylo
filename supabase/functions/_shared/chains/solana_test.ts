import { pickMatch, type Candidate } from "./solana.ts";

const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a, (_, v) => typeof v === "bigint" ? v.toString() : v) !== JSON.stringify(b, (_, v) => typeof v === "bigint" ? v.toString() : v)) throw new Error(`${m} expected ${String(JSON.stringify(b, (_, v) => typeof v === "bigint" ? v.toString() : v))} got ${String(JSON.stringify(a, (_, v) => typeof v === "bigint" ? v.toString() : v))}`); };
const E = 1_000_000_000n, TOL = 1_500_000n; // expected 1 SOL, tolerance 0.0015 SOL
const c = (sig: string, delta: bigint, blockTime = 1000): Candidate => ({ sig, delta, blockTime });
const pick = (cs: Candidate[]) => pickMatch(cs, E, TOL, 1000, 3600, 120);

Deno.test("exact amount matches", () => eq(pick([c("a", E)])?.tolerant, false));
Deno.test("exact beats a tolerant payment", () => eq(pick([c("t", E + 1000n), c("x", E)])?.txHash, "x"));
Deno.test("overpay within tolerance matches, flagged tolerant", () => { const m = pick([c("a", E + TOL)]); eq(m?.tolerant, true); eq(m?.received, E + TOL); });
Deno.test("overpay beyond tolerance does not match", () => eq(pick([c("a", E + TOL + 1n)]), null));
Deno.test("underpay never matches", () => eq(pick([c("a", E - 1n)]), null));
Deno.test("tolerant match must be recent after lock", () => eq(pick([c("a", E + 5n, 1000 - 121)]), null));
Deno.test("tolerant match just inside the window", () => eq(pick([c("a", E + 5n, 1000 - 120)])?.txHash, "a"));
Deno.test("several tolerant payments: earliest wins", () => eq(pick([c("new", E + 9n, 1100), c("old", E + 7n, 1010)])?.txHash, "old"));
