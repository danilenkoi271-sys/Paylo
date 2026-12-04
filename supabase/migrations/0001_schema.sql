-- Payoria schema. Money amounts are stored in integer base units (sats, lamports,
-- micro-USDC...) as numeric(40,0); coin_amount is the human-readable decimal.

create type public.coin as enum ('BTC', 'LTC', 'SOL', 'USDC', 'USDT');
create type public.invoice_status as enum ('pending', 'paid', 'expired');

create table public.merchants (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid unique references auth.users (id) on delete set null,
  name         text not null check (char_length(name) between 1 and 100),
  api_key_hash text not null unique,          -- sha256 hex of the API key; raw key is never stored
  success_url  text check (success_url is null or char_length(success_url) <= 2048),
  created_at   timestamptz not null default now()
);

create table public.merchant_addresses (
  merchant_id uuid not null references public.merchants (id) on delete cascade,
  coin        public.coin not null,
  -- For USDC/USDT this is the merchant's Solana WALLET address; the associated
  -- token account is derived from it at runtime.
  address     text not null check (char_length(address) between 20 and 120),
  created_at  timestamptz not null default now(),
  primary key (merchant_id, coin)
);

create table public.invoices (
  id               uuid primary key default gen_random_uuid(),   -- random v4: unguessable
  merchant_id      uuid not null references public.merchants (id) on delete cascade,
  fiat_amount      numeric(14, 2) not null check (fiat_amount > 0),
  fiat_currency    text not null check (fiat_currency ~ '^[A-Z]{3}$'),
  order_id         text check (order_id is null or char_length(order_id) <= 128),
  success_url      text check (success_url is null or char_length(success_url) <= 2048),
  status           public.invoice_status not null default 'pending',
  created_at       timestamptz not null default now(),
  -- Before a coin is chosen this is the invoice's overall lifetime; select-coin
  -- replaces it with now() + the lock window.
  expires_at       timestamptz not null,
  paid_at          timestamptz,
  chosen_coin      public.coin,
  coin_amount      numeric(30, 12),          -- human units, display only
  coin_amount_base numeric(40, 0),           -- integer base units: what we match on-chain
  coin_address     text,                     -- address (wallet address for USDC/USDT) copied at lock time
  price_used       numeric(30, 8),           -- USD per coin used at lock time (audit)
  locked_at        timestamptz,
  tx_hash          text,
  next_check_at    timestamptz not null default now(),
  check_failures   integer not null default 0,
  constraint invoices_lock_complete check (
    (chosen_coin is null and coin_amount is null and coin_amount_base is null
       and coin_address is null and locked_at is null)
    or
    (chosen_coin is not null and coin_amount is not null and coin_amount_base > 0
       and coin_address is not null and locked_at is not null)
  ),
  constraint invoices_paid_complete check (
    status <> 'paid' or (paid_at is not null and tx_hash is not null and chosen_coin is not null)
  )
);

create index invoices_merchant_idx on public.invoices (merchant_id, created_at desc);
create index invoices_poll_idx on public.invoices (next_check_at)
  where status = 'pending' and chosen_coin is not null;
create index invoices_expiry_idx on public.invoices (expires_at) where status = 'pending';

-- One transaction can pay at most one invoice.
create unique index invoices_tx_hash_uniq on public.invoices (tx_hash) where tx_hash is not null;

-- Two live invoices can never share (coin, address, exact amount). This is what
-- makes "unique dust" matching safe; select-coin retries with new dust on conflict.
create unique index invoices_pending_amount_uniq
  on public.invoices (chosen_coin, coin_address, coin_amount_base)
  where status = 'pending' and chosen_coin is not null;
