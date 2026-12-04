// GET /verify-endpoints  ->  pretty-printed JSON report. Open the URL in any browser.
// Calls every external endpoint Payoria depends on, from Supabase's network (the same place the poller
// runs), and reports status, latency, whether the response has the shape the code expects, and any
// rate-limit headers the provider sent. Self-contained on purpose: no database, no secrets, no shared code.
//
// Safety: only fixed hosts are contacted. The optional ?btc= ?ltc= ?sol= parameters let you test with your
// own address, are strictly validated, and only ever appear in a URL path. Results are cached for 60 s per
// instance so this public URL cannot be used to hammer the public APIs. Delete this function before launch.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

interface Check {
  group: string;
  name: string;
  method: "GET" | "POST";
  url: string;
  body?: unknown;
  /** Return null if the parsed body has the expected shape, else a short description of what is wrong. */
  expect: (body: any) => string | null;
  note?: string;
  /** If set, the check is not run and this reason is reported instead. */
  skip?: string;
}

const ADDR_RE = /^[A-Za-z0-9]{20,100}$/;
const pick = (p: string | null, d: string) => (p && ADDR_RE.test(p) ? p : d);

const MAINNET_USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const DEVNET_USDC = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";

const rpcBody = (method: string, params: unknown[] = []) => ({ jsonrpc: "2.0", id: 1, method, params });
const rpcOk = (b: any) => (b?.error ? `rpc error: ${b.error.message}` : b?.result === undefined ? "no result field" : null);
const num = (b: any) => (typeof b === "number" && b > 0 ? null : "expected a positive number");
const ticker = (symbol: string) => (b: any) =>
  b?.symbol !== symbol ? "symbol mismatch" : typeof b?.price !== "string" || !(Number(b.price) > 0) ? "price missing or not a positive numeric string" : null;
const txList = (b: any) =>
  !Array.isArray(b) ? "expected an array of txs"
    : b.length && !(typeof b[0].txid === "string" && Array.isArray(b[0].vout) && b[0].status) ? "tx objects lack txid/vout/status"
    : null;

interface Addrs { btc: string; tbtc: string | null; ltc: string | null; tltc: string | null; sol: string }

function buildChecks(a: Addrs): Check[] {
  const sol = a.sol;
  const checks: Check[] = [];
  // --- Prices (Binance public market data, no key) ---
  for (const s of ["BTCUSDT", "LTCUSDT", "SOLUSDT", "EURUSDT", "GBPUSDT"]) {
    checks.push({ group: "price", name: `binance ${s}`, method: "GET", url: `https://api.binance.com/api/v3/ticker/price?symbol=${s}`, expect: ticker(s),
      note: s.startsWith("EUR") || s.startsWith("GBP") ? "only needed if you accept EUR/GBP invoices" : undefined });
  }
  checks.push({ group: "price", name: "binance alt host (data-api.binance.vision) BTCUSDT", method: "GET",
    url: "https://data-api.binance.vision/api/v3/ticker/price?symbol=BTCUSDT", expect: ticker("BTCUSDT"),
    note: "market-data-only mirror; a fallback if api.binance.com blocks the region Supabase runs in" });

  // --- Bitcoin / Litecoin: mempool.space-style explorers ---
  const explorers: { id: string; base: string; addr: string | null; param: string }[] = [
    { id: "btc mainnet", base: "https://mempool.space/api", addr: a.btc, param: "btc" },
    { id: "btc testnet4", base: "https://mempool.space/testnet4/api", addr: a.tbtc, param: "tbtc" },
    { id: "ltc mainnet", base: "https://litecoinspace.org/api", addr: a.ltc, param: "ltc" },
    { id: "ltc testnet", base: "https://litecoinspace.org/testnet/api", addr: a.tltc, param: "tltc" },
  ];
  for (const e of explorers) {
    const group = e.id.startsWith("btc") ? "bitcoin" : "litecoin";
    checks.push({ group, name: `${e.id} tip height`, method: "GET", url: `${e.base}/blocks/tip/height`, expect: num });
    checks.push({ group, name: `${e.id} address txs`, method: "GET", url: `${e.base}/address/${e.addr ?? "ADDRESS"}/txs`, expect: txList,
      skip: e.addr ? undefined : `skipped: add ?${e.param}=<a valid ${e.id} address> to the URL to test this endpoint` });
  }

  // --- Solana JSON-RPC ---
  for (const [net, url, mint] of [["mainnet-beta", "https://api.mainnet-beta.solana.com", MAINNET_USDC], ["devnet", "https://api.devnet.solana.com", DEVNET_USDC]] as const) {
    checks.push({ group: "solana", name: `${net} getHealth`, method: "POST", url, body: rpcBody("getHealth"), expect: (b) => (b?.result === "ok" ? null : rpcOk(b) ?? `unexpected result ${JSON.stringify(b?.result)}`) });
    checks.push({ group: "solana", name: `${net} getSignaturesForAddress`, method: "POST", url,
      body: rpcBody("getSignaturesForAddress", [sol, { limit: 1, commitment: "finalized" }]),
      expect: (b) => rpcOk(b) ?? (Array.isArray(b.result) ? null : "result is not an array") });
    checks.push({ group: "solana", name: `${net} getTransaction (jsonParsed)`, method: "POST", url,
      body: rpcBody("getTransaction", ["1111111111111111111111111111111111111111111111111111111111111111111111111111111111111", { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }]),
      expect: (b) => (b?.error || b?.result === null ? null : "expected an rpc error or null for a bogus signature"),
      note: "bogus signature on purpose: only proves the endpoint answers this method. Real tx parsing is untested until a live payment is polled" });
    checks.push({ group: "solana", name: `${net} getAccountInfo (USDC mint)`, method: "POST", url,
      body: rpcBody("getAccountInfo", [mint, { encoding: "base64" }]),
      expect: (b) => rpcOk(b) ?? (b.result?.value ? null : "USDC mint account not found on this cluster") });
  }
  return checks;
}

const RATE_HEADERS = ["retry-after", "x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset", "x-mbx-used-weight", "x-mbx-used-weight-1m", "ratelimit-limit", "ratelimit-remaining"];

async function run(c: Check) {
  if (c.skip) return { group: c.group, name: c.name, url: c.url, skipped: true, ok: null, reason: c.skip };
  const started = performance.now();
  try {
    const res = await fetch(c.url, {
      method: c.method,
      headers: c.body ? { "content-type": "application/json" } : undefined,
      body: c.body ? JSON.stringify(c.body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    const ms = Math.round(performance.now() - started);
    const text = await res.text();
    let parsed: unknown = null;
    try { parsed = JSON.parse(text); } catch { /* non-JSON body */ }
    const rate: Record<string, string> = {};
    for (const h of RATE_HEADERS) { const v = res.headers.get(h); if (v) rate[h] = v; }
    const shape = parsed === null ? `body is not JSON: ${text.slice(0, 120)}` : c.expect(parsed);
    return {
      group: c.group, name: c.name, url: c.url,
      reachable: true, http_status: res.status, ms,
      ok: res.ok && shape === null,
      shape_error: shape, ...(Object.keys(rate).length ? { rate_limit_headers: rate } : {}),
      sample: text.slice(0, 160), ...(c.note ? { note: c.note } : {}),
    };
  } catch (e) {
    return { group: c.group, name: c.name, url: c.url, reachable: false, ok: false, ms: Math.round(performance.now() - started), error: (e as Error).message, ...(c.note ? { note: c.note } : {}) };
  }
}

let cache: { at: number; key: string; body: string } | null = null;
const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "GET") return new Response('{"error":"method_not_allowed"}', { status: 405, headers });
  const u = new URL(req.url);
  const opt = (k: string) => { const v = u.searchParams.get(k); return v && ADDR_RE.test(v) ? v : null; };
  const addrs: Addrs = {
    btc: pick(u.searchParams.get("btc"), "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa"), // Bitcoin genesis address
    tbtc: opt("tbtc"), ltc: opt("ltc"), tltc: opt("tltc"),
    sol: pick(u.searchParams.get("sol"), "1nc1nerator11111111111111111111111111111111"), // Solana incinerator
  };
  const key = JSON.stringify(addrs);
  if (cache && cache.key === key && Date.now() - cache.at < 60_000) return new Response(cache.body, { headers });

  const results = await Promise.all(buildChecks(addrs).map(run));
  const failed = results.filter((r) => r.ok === false);
  const skipped = results.filter((r) => r.ok === null);
  const body = JSON.stringify({
    generated_at: new Date().toISOString(),
    summary: { total: results.length, ok: results.filter((r) => r.ok).length, failed: failed.length, skipped: skipped.length, failed_names: failed.map((f) => f.name) },
    how_to_read: "ok=true means HTTP 2xx AND the body has the shape Payoria's code expects. reachable=false means this network cannot reach the host. Testnet and mainnet are both checked; you only need the set matching NETWORK. Optional query params: ?btc= ?tbtc= ?ltc= ?tltc= ?sol= test the address endpoints with your own addresses.",
    results,
  }, null, 2);
  cache = { at: Date.now(), key, body };
  return new Response(body, { headers });
});
