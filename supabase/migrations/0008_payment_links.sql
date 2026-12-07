-- Reusable merchant payment links: each visit to /p/<id> creates a fresh invoice for the fixed amount.
create table if not exists public.payment_links (
  id           uuid primary key default gen_random_uuid(),
  merchant_id  uuid not null references public.merchants(id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 80),
  fiat_amount  numeric(14, 2) not null check (fiat_amount > 0),
  fiat_currency text not null default 'USD',
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);
create index if not exists payment_links_merchant_idx on public.payment_links (merchant_id, created_at desc);
alter table public.payment_links enable row level security; -- no policies: only edge functions (service role) touch it
