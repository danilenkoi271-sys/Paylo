// Shared merchant helpers used by merchant-api (self-serve sign-up).
import { PublicKey } from "npm:@solana/web3.js@1.98.0";
import { addressLooksValid, COINS, coinSupported, isCoin, mintFor, type Coin } from "./coins.ts";
import { ChainError } from "./chains/types.ts";
import { ataExists } from "./chains/solana.ts";

export function newApiKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32)); // 256 bits of CSPRNG output
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `pk_${b64}`; // 3 + 43 chars
}

export interface AddressCheck {
  entries: { coin: Coin; address: string }[];
  problems: Record<string, string>;
  /** Set when the Solana RPC could not be reached, so token-account checks were inconclusive. */
  rpcError?: string;
}

/**
 * Validate a { COIN: address } map. Blank values mean "coin not enabled" and are skipped.
 * USDC/USDT take the merchant's Solana WALLET address; its associated token account for the mint
 * must already exist on chain or transfers could not land.
 */
export async function validateAddresses(raw: unknown): Promise<AddressCheck> {
  const out: AddressCheck = { entries: [], problems: {} };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    out.problems.addresses = "addresses must be an object";
    return out;
  }
  for (const [coin, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "string" && value.trim() === "") continue; // not enabled
    if (!isCoin(coin) || typeof value !== "string") { out.problems[coin] = "unknown coin or bad address"; continue; }
    const a = value.trim();
    if (!addressLooksValid(coin, a)) { out.problems[coin] = "address format is invalid for this network"; continue; }
    if (COINS[coin].chain === "sol" || COINS[coin].chain === "spl") {
      try { new PublicKey(a); } catch { out.problems[coin] = "not a valid Solana address"; continue; }
    }
    if (!coinSupported(coin)) { out.problems[coin] = "this coin is not available on this network yet"; continue; }
    out.entries.push({ coin, address: a });
  }
  for (const e of out.entries) {
    const mint = mintFor(e.coin);
    if (!mint || out.problems[e.coin]) continue;
    try {
      if (!(await ataExists(e.address, mint))) {
        out.problems[e.coin] = `no ${e.coin} token account exists for this wallet yet. Receive a tiny ${e.coin} amount (or create the token account in your wallet) first, then save again.`;
      }
    } catch (err) {
      if (err instanceof ChainError) { out.rpcError = err.message; break; }
      throw err;
    }
  }
  return out;
}
