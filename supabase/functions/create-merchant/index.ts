// POST /create-merchant  (header x-admin-secret: <ADMIN_SECRET>)   ADMIN ONLY for now.
// Body: { name, success_url?, user_id?, addresses: { BTC?, LTC?, SOL?, USDC?, USDT? } }
// Returns the API key ONCE. Only its SHA-256 hash is stored.
// For USDC/USDT the address is the merchant's Solana WALLET; its associated token account for the mint
// must already exist on chain (the merchant creates it by receiving or being sent a first token), else we refuse.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { PublicKey } from "npm:@solana/web3.js@1.98.0";
import { addressLooksValid, COINS, coinSupported, isCoin, mintFor, type Coin } from "../_shared/coins.ts";
import { ChainError } from "../_shared/chains/index.ts";
import { ataExists } from "../_shared/chains/solana.ts";
import { db } from "../_shared/db.ts";
import { json, preflight, readJson, safeEqual, sha256Hex, UUID_RE, validSuccessUrl } from "../_shared/http.ts";

function newApiKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32)); // 256 bits of CSPRNG output
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `pk_${b64}`; // 3 + 43 chars
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const adminSecret = Deno.env.get("ADMIN_SECRET") ?? "";
  const given = req.headers.get("x-admin-secret") ?? "";
  if (adminSecret.length < 24 || !(await safeEqual(given, adminSecret))) return json({ error: "unauthorized" }, 401);

  const body = await readJson(req);
  if (!body) return json({ error: "invalid_json" }, 400);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 1 || name.length > 100) return json({ error: "invalid_name" }, 400);
  let successUrl: string | null = null;
  if (body.success_url !== undefined && body.success_url !== null) {
    successUrl = validSuccessUrl(body.success_url);
    if (!successUrl) return json({ error: "invalid_success_url" }, 400);
  }
  const userId = body.user_id === undefined || body.user_id === null ? null : String(body.user_id);
  if (userId !== null && !UUID_RE.test(userId)) return json({ error: "invalid_user_id" }, 400);

  const raw = body.addresses;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return json({ error: "addresses_required" }, 400);
  const entries: { coin: Coin; address: string }[] = [];
  const problems: Record<string, string> = {};
  for (const [coin, address] of Object.entries(raw as Record<string, unknown>)) {
    if (!isCoin(coin) || typeof address !== "string") { problems[coin] = "unknown coin or bad address"; continue; }
    const a = address.trim();
    if (!addressLooksValid(coin, a)) { problems[coin] = "address format invalid for this network"; continue; }
    if (COINS[coin].chain === "sol" || COINS[coin].chain === "spl") {
      try { new PublicKey(a); } catch { problems[coin] = "not a valid Solana address"; continue; }
    }
    if (!coinSupported(coin)) { problems[coin] = "no mint configured for this coin on this network"; continue; }
    entries.push({ coin, address: a });
  }
  if (entries.length === 0 && Object.keys(problems).length === 0) problems.addresses = "at least one coin address is required";

  // Token accounts: transfers can only land if the merchant's ATA for the mint already exists.
  for (const e of entries) {
    const mint = mintFor(e.coin);
    if (!mint) continue;
    try {
      if (!(await ataExists(e.address, mint))) {
        problems[e.coin] = `no ${e.coin} associated token account exists for this wallet yet. Create it first (e.g. receive a tiny ${e.coin} amount or create the ATA in your wallet), then retry.`;
      }
    } catch (err) {
      if (err instanceof ChainError) return json({ error: "solana_rpc_unavailable", detail: err.message }, 502);
      throw err;
    }
  }
  if (Object.keys(problems).length) return json({ error: "invalid_addresses", problems }, 422);

  const apiKey = newApiKey();
  const { data: m, error } = await db().from("merchants").insert({
    name, success_url: successUrl, user_id: userId, api_key_hash: await sha256Hex(apiKey),
  }).select("id").single();
  if (error || !m) return json({ error: "server_error", detail: error?.code === "23503" ? "user_id does not exist" : undefined }, 500);

  const { error: aErr } = await db().from("merchant_addresses")
    .insert(entries.map((e) => ({ merchant_id: m.id, coin: e.coin, address: e.address })));
  if (aErr) {
    await db().from("merchants").delete().eq("id", m.id); // roll back
    return json({ error: "server_error" }, 500);
  }
  return json({
    merchant_id: m.id,
    api_key: apiKey,
    notice: "Store this API key now. It is shown once and only its hash is kept.",
  }, 201);
});
