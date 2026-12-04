# Payoria

A small hosted crypto checkout (test project). A merchant gets an API key, their backend creates an invoice, the customer is redirected to `/pay/:invoiceId`, picks a coin, pays, and a scheduled poller marks the invoice paid. The merchant's site confirms by calling `/invoice-status`.

Stack: React 18 + Vite + TypeScript, Supabase (Postgres + Edge Functions).
Coins: BTC, LTC, SOL, and USDC / USDT on Solana.

> **Status: built without network access.** Every external endpoint below is **UNVERIFIED**. Deploy the `verify-endpoints` function and open its URL before trusting anything. See [Before going live](#before-going-live).

## How it works

1. `create-merchant` (admin only) creates a merchant, stores its per-coin addresses and returns the API key **once** (only a SHA-256 hash is stored).
2. Merchant backend: `POST /create-invoice` with `Authorization: Bearer <api key>` and `{ amount, currency, order_id, success_url }` returns `{ invoice_id, checkout_url }`.
3. Customer opens `checkout_url` (`/pay/:invoiceId`). The page calls `get-invoice`, then `select-coin`, which on the server looks up the merchant's address, fetches the price, converts, adds unique dust, and **locks** coin, amount and address for 15 minutes.
4. The page shows the amount, address and a QR code (rendered in the browser with `qrcode` from a server-built payment URI).
5. `poll-payments` runs every minute via pg_cron and checks only pending, locked invoices, each at most every 20 s with exponential backoff on errors.
6. On a match the invoice becomes `paid`. The checkout page sees it and redirects to `success_url?invoice_id=…`. **The merchant must not trust that redirect**: call `GET /invoice-status?id=…` and check `status === "paid"`.

### Unique-amount ("dust") matching
Several customers can pay the same merchant address at once, so each locked amount gets a small random extra (BTC ≤199 sat, LTC ≤9999 litoshi, SOL ≤99999 lamports, USDC/USDT ≤0.009999). A partial unique index guarantees no two live invoices share (coin, address, amount). A payment matches an invoice only if the **exact** amount arrives. Customers are told this on the checkout page. Wrong or rounded amounts are **not** auto-matched; they need manual review.

## Layout

```
supabase/migrations/0001_schema.sql   tables, enums, constraints, unique indexes
supabase/migrations/0002_rls.sql      RLS + claim_due_invoices()
supabase/migrations/0003_cron.sql     pg_cron + pg_net poller schedule (reads Vault secrets)
supabase/functions/_shared/           config, amounts (BigInt math + tests), coins, prices, chains/
supabase/functions/create-merchant    ADMIN ONLY (x-admin-secret)
supabase/functions/merchant-api       self-serve merchant account (signed-in user's JWT): save addresses, API key, test invoice
supabase/functions/create-invoice     merchant API key
supabase/functions/select-coin        locks price/amount/address
supabase/functions/get-invoice        public checkout view of one invoice
supabase/functions/invoice-status     public, returns { status } only
supabase/functions/poll-payments      cron (x-cron-secret)
supabase/functions/verify-endpoints   public diagnostics, DELETE BEFORE LAUNCH
src/                                  /login, /dashboard (merchant sign-up), /pay/:invoiceId (checkout)
```

## Setup

```bash
npm install
cp .env.example .env          # set VITE_API_BASE_URL=https://<ref>.supabase.co/functions/v1
npm run dev                   # or: npm run build
deno test supabase/functions/_shared/amounts_test.ts
```

Apply migrations `0001`–`0003` to your Supabase project, deploy the functions (all use `verify_jwt = false`; each authenticates itself), then set **edge function secrets**:

| Secret | Purpose |
|---|---|
| `ADMIN_SECRET` | ≥24 random chars, guards `create-merchant` |
| `CRON_SECRET` | ≥24 random chars, guards `poll-payments` |
| `CHECKOUT_BASE_URL` | where the frontend is hosted, e.g. `https://pay.example.com` (no trailing slash) |
| `NETWORK` | `testnet` (default) or `mainnet` |
| `BTC_API_URL`, `LTC_API_URL`, `SOLANA_RPC_URL`, `PRICE_API_URL` | optional overrides, swap in keyed providers here, no code change |
| `USDC_MINT`, `USDT_MINT` | optional. Devnet has no official USDT: set your own test mint or USDT stays disabled on testnet |
| `ALLOWED_ORIGIN` | CORS origin (default `*`; set to the checkout origin) |
| `LOCK_MINUTES`, `MIN_RECHECK_SECONDS`, `BTC_CONFIRMATIONS`, `LTC_CONFIRMATIONS`, … | tunables, see `_shared/config.ts` |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided by the platform.

### Scheduling
Create the two Vault secrets once, in the SQL editor (the cron job does nothing until both exist):

```sql
select vault.create_secret('https://<ref>.supabase.co/functions/v1/poll-payments', 'payoria_poller_url');
select vault.create_secret('<same value as the CRON_SECRET secret>', 'payoria_cron_secret');
```

pg_cron runs every minute (its minimum). The 15–30 s per-invoice limit is enforced by `invoices.next_check_at`, not the schedule.

### Self-serve merchant sign-up (dashboard)
Open `/login`, sign up, then in `/dashboard` paste your own receiving address per coin. The API key is shown **once** on creation (rotate it any time). "Open checkout" creates a test invoice and opens the customer page. Uses Supabase Auth email + password: for quick testing turn off **Authentication → Providers → Email → Confirm email** in the dashboard, otherwise sign-up waits for an email (the built-in mailer is heavily rate-limited). Public sign-up means anyone with the URL can create a merchant: fine for testing, add abuse controls before wider use.

### Create a merchant (admin)
```bash
curl -X POST "$API/create-merchant" -H "x-admin-secret: $ADMIN_SECRET" -H 'content-type: application/json' \
  -d '{"name":"Test Shop","success_url":"https://shop.example/thanks",
       "addresses":{"BTC":"tb1…","LTC":"tltc1…","SOL":"<wallet>","USDC":"<same wallet>","USDT":"<same wallet>"}}'
```
For USDC/USDT, give the merchant's **Solana wallet**. Its associated token account for each mint **must already exist** (create it in the wallet or receive a tiny amount first). Otherwise transfers cannot land, and `create-merchant` refuses with an explanation. Tell merchants to do this during setup.

## External endpoints

All URLs are config. **None verified.** Rate-limit figures are from memory of provider docs and must be re-checked.

| Used for | Endpoint | Documented/expected limit (verify) |
|---|---|---|
| Prices | `GET https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT\|LTCUSDT\|SOLUSDT` (+ `EURUSDT`, `GBPUSDT` only if you accept those currencies). Fallback mirror to test: `data-api.binance.vision` | Weight-based per IP (≈6000/min; ticker-by-symbol is cheap). Binance blocks some regions, including some US-hosted IPs: **check from Supabase's region**. |
| BTC | `GET https://mempool.space/api/address/:addr/txs`, `/blocks/tip/height`. Testnet: `…/testnet4/api/…` | Not formally published; fair-use, may return 429. Returns mempool + ~25 latest confirmed txs. |
| LTC | `GET https://litecoinspace.org/api/address/:addr/txs`, `/blocks/tip/height`. Testnet path `…/testnet/api/…` is a **guess** | Unknown; same software as mempool.space. Confirm testnet exists. |
| Solana | JSON-RPC POST `https://api.mainnet-beta.solana.com` (devnet: `api.devnet.solana.com`): `getSignaturesForAddress`, `getTransaction` (jsonParsed), `getAccountInfo` | Public RPC is for light use only; I recall ~100 req/10 s per IP and ~40/10 s per method, and it may block heavy or server traffic. Use a keyed RPC for anything real. |

Polling cost: per pending invoice, 1 request every ≥20 s for BTC/LTC (plus 1 tip lookup if >1 confirmation), and 1 `getSignaturesForAddress` plus up to 10 `getTransaction` for Solana.

## Before going live

1. **Run `verify-endpoints`** (`https://<ref>.supabase.co/functions/v1/verify-endpoints`, optionally with `?tbtc=` `?ltc=` `?tltc=` `?sol=` addresses) and fix every `ok:false`. Confirm Binance is reachable from Supabase's region, the litecoinspace testnet path exists, and the Solana RPC answers `getSignaturesForAddress`/`getTransaction`.
2. **Test the full flow on testnet/devnet** with real transfers for each coin, especially SPL token detection and the exact-amount match. Parsing code is written from documented response shapes and has not seen a live transaction.
3. **Address validation is format-only** (no bech32/base58 checksums) for BTC/LTC. Add checksum validation before accepting merchants you don't control.
4. **Mainnet is a deliberate switch**: set `NETWORK=mainnet`, review all endpoint URLs, and only then register addresses that receive real funds. Never point a mainnet merchant address at an unverified setup.
5. **Replace public endpoints** with keyed providers (via the secrets above) and re-measure limits.
6. **Delete `verify-endpoints`.**
7. Decide policy for edge cases the code does not handle: overpayment/underpayment, payment after expiry (a final check runs at expiry, later payments are ignored), customers who pick the wrong coin (locked once chosen), refunds.
8. Add rate limiting on `create-invoice`/`select-coin`, restrict `ALLOWED_ORIGIN`, set up monitoring on `poll-payments` logs, and review Supabase advisors (RLS/security).
9. Confirm 1 confirmation is the right risk level for BTC/LTC (`*_CONFIRMATIONS`). Solana uses `finalized`.

## Not built yet

- **Webhooks** to merchants (merchants poll `/invoice-status`).
- TODO (planned): **merchant-facing integration docs page** and a copy-paste prompt for Lovable.
- Merchant dashboard UI (RLS policies keyed to `merchants.user_id` are in place for it), public merchant sign-up.
