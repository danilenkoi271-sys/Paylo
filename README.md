# Payfi

The quickest, simplest way to accept **SOL**. A merchant signs up, pastes their own Solana wallet address and gets an API key. Their site or backend creates an invoice, the customer pays on a hosted checkout (`/pay/:invoiceId`), the customer presses **I have paid** and the server checks the chain once and marks the invoice paid, and the merchant confirms via `/invoice-status`. Funds go straight to the merchant's wallet: Payfi never holds them.

Stack: React 18 + Vite + TypeScript, Supabase (Postgres + Edge Functions). Solana only.

## How it works

1. Merchant signs up in the dashboard (`/login` → `/dashboard`): business name, Solana address, optional success URL. The API key (`pk_…`) is shown **once**; only its SHA-256 hash is stored.
2. Merchant backend: `POST /create-invoice` with `Authorization: Bearer <api key>` and `{ amount, currency, order_id, success_url }` returns `{ invoice_id, checkout_url }`.
3. Customer opens `checkout_url`. The page calls `get-invoice`, then `select-coin` (coin is always `SOL`), which on the server looks up the merchant's address, fetches the Binance `SOLUSDT` price, converts, adds unique dust and **locks** amount and address for 15 minutes.
4. The page shows the amount, address and a QR code (a server-built `solana:` payment URI rendered in the browser). The orb animates through waiting → success / expired.
5. `check-payment` runs when the customer presses **I have paid**: exactly one on-chain check per click, throttled to one per invoice every 10 s. There is no background polling. Unchecked invoices expire lazily (10 min after `expires_at`). It uses `getSignaturesForAddress` + `getTransaction` at `finalized` commitment.
6. On a match the invoice becomes `paid` and the checkout redirects to `success_url?invoice_id=…`. **The merchant must not trust that redirect**: call `GET /invoice-status?id=…` and check `status === "paid"`.

### Unique-amount ("dust") matching
Each locked amount is rounded up to a multiple of 10 lamports (so it shows with 8 decimals, which exchanges like Kraken accept) and gets a small random extra (≤ 99,990 lamports in steps of 10, about $0.007) so concurrent invoices to one address stay distinguishable. A partial unique index guarantees no two live invoices share (address, amount). An exact lamport match always wins. The sender must be a different wallet from the receiver (a self-send nets zero).

**Small overpayment tolerance:** a payment that is *above* the locked amount by at most `TOLERANCE_USD_CENTS` (default 10 cents, converted at the invoice's locked price) is also accepted, but only when it is the sole locked, unexpired invoice waiting on that address and the transaction landed within `TOLERANCE_SLACK_SECONDS` (120) of the lock. The check and the update are atomic (`mark_paid_sole_invoice`). Underpayments never match. A transaction that already paid one invoice can never pay another. The amount actually received is stored in `invoices.amount_received_base`. Caveat: the sender is not verified, so any deposit to that address in the window that lands in the range counts while the invoice is the only one waiting.

## Layout

```
supabase/migrations/0001_schema.sql   tables, enums, constraints, unique indexes
supabase/migrations/0002_rls.sql      RLS + claim_due_invoices()
supabase/migrations/0003_cron.sql     (old poller schedule; removed again by 0006)
supabase/migrations/0004_sol_only.sql CHECK constraints: SOL is the only coin
supabase/migrations/0005_tolerant_payment.sql amount_received_base + mark_paid_sole_invoice()
supabase/functions/_shared/           config, amounts (BigInt math + tests), coins (+ address validation), prices, chains/solana
supabase/functions/merchant-api       self-serve merchant account (signed-in user's JWT)
supabase/functions/create-invoice     merchant API key
supabase/functions/select-coin        locks price/amount/address
supabase/functions/get-invoice        public checkout view of one invoice
supabase/functions/invoice-status     public, returns { status } only
supabase/functions/check-payment      "I have paid" button: one chain check per call
supabase/functions/create-merchant    retired stub, returns 410
supabase/functions/verify-endpoints   public diagnostics, DELETE BEFORE LAUNCH
src/pages/                            Landing, Login, Dashboard, Pay
src/components/                       Logo, Orb (wraps @yogesharc/thinking-orbs), QrCode, CopyButton
```

The old `coin` enum still contains BTC/LTC/USDC/USDT (dropping enum values is destructive); the database refuses anything but SOL via CHECK constraints.

## Setup

```bash
npm install
npm run dev                   # or: npm run build
deno test supabase/functions/_shared/
```

The Supabase URL and publishable key are baked into `src/lib` as defaults (both public), so hosts like Lovable need no env vars. Apply migrations `0001`–`0004`, deploy the functions (all `verify_jwt = false`; each authenticates itself), then set **edge function secrets**:

| Secret | Purpose |
|---|---|
| `CRON_SECRET` | no longer used (the poller was removed) |
| `CHECKOUT_BASE_URL` | where the frontend is hosted (no trailing slash) |
| `NETWORK` | `testnet` (Solana devnet, default) or `mainnet` |
| `SOLANA_RPC_URL`, `PRICE_API_URL` | optional overrides, swap in a keyed provider with no code change |
| `TOLERANCE_USD_CENTS`, `TOLERANCE_SLACK_SECONDS` | overpayment tolerance (defaults 10 and 120) |
| `LOCK_MINUTES`, `MIN_RECHECK_SECONDS`, … | tunables, see `_shared/config.ts` |

## External endpoints

| What | Endpoint |
|---|---|
| Price | `GET https://api.binance.com/api/v3/ticker/price?symbol=SOLUSDT` (+ `EURUSDT` / `GBPUSDT` for those currencies) |
| Chain | Solana JSON-RPC: `api.mainnet-beta.solana.com` (mainnet) or `api.devnet.solana.com` (testnet) |

The public Solana RPC is rate-limited; use a keyed provider via `SOLANA_RPC_URL` before real traffic. Binance blocks some regions: verified reachable from Supabase's eu-west-1 via `verify-endpoints`.

## Before going live
1. Delete the `verify-endpoints` function.
2. Move off the public Solana RPC (`SOLANA_RPC_URL`).
3. Confirm email confirmation / sign-up settings in Supabase Auth are what you want.
4. Decide a policy for under/over-payments (currently not auto-matched, manual review).
5. Set `ALLOWED_ORIGIN` to your frontend origin instead of `*`.

## Not built yet (TODO)
- Merchant integration docs page and a copy-paste install prompt for Lovable / Emergent. The landing page's "one-click install" messaging describes where the product is heading; the installer itself is not built.
- Webhooks (merchants poll `/invoice-status`).

## Orbs
Payment animations use [`@yogesharc/thinking-orbs`](https://thinkingorbs.com) (MIT). State mapping lives in `src/components/Orb.tsx`: idle → `idle`, locking price → `working`, waiting for payment → `searching`, price feed retry → `retrying`, paid → `compacting` (fuse, green), expired → paused `idle`. The logo is a static dot-sphere in `src/components/Logo.tsx`.
