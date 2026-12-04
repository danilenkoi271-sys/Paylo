// Shared merchant helpers used by merchant-api.
import { isCoin, isSolanaAddress, type Coin } from "./coins.ts";

export function newApiKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32)); // 256 bits of CSPRNG output
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `pk_${b64}`; // 3 + 43 chars
}

export interface AddressCheck {
  entries: { coin: Coin; address: string }[];
  problems: Record<string, string>;
}

/** Validate a { COIN: address } map. Blank values mean "not set". Only SOL is accepted. */
export function validateAddresses(raw: unknown): AddressCheck {
  const out: AddressCheck = { entries: [], problems: {} };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    out.problems.addresses = "addresses must be an object";
    return out;
  }
  for (const [coin, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "string" && value.trim() === "") continue;
    if (!isCoin(coin) || typeof value !== "string") { out.problems[coin] = "Payoria only supports SOL"; continue; }
    const a = value.trim();
    if (!isSolanaAddress(a)) { out.problems[coin] = "that is not a valid Solana address"; continue; }
    out.entries.push({ coin, address: a });
  }
  return out;
}
