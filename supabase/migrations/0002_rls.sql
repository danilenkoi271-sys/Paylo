-- Row level security. Edge functions use the service role (which bypasses RLS) for
-- all writes. Authenticated merchants may only READ their own rows; anon reads nothing.

alter table public.merchants enable row level security;
alter table public.merchant_addresses enable row level security;
alter table public.invoices enable row level security;

create policy merchants_select_own on public.merchants
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy merchant_addresses_select_own on public.merchant_addresses
  for select to authenticated
  using (merchant_id in (select id from public.merchants where user_id = (select auth.uid())));

create policy invoices_select_own on public.invoices
  for select to authenticated
  using (merchant_id in (select id from public.merchants where user_id = (select auth.uid())));

-- Defense in depth: no direct table access for anon, read-only for authenticated,
-- and never expose api_key_hash to the Data API.
revoke all on public.merchants, public.merchant_addresses, public.invoices from anon, authenticated;
grant select (id, user_id, name, success_url, created_at) on public.merchants to authenticated;
grant select on public.merchant_addresses, public.invoices to authenticated;

-- Poller helper: atomically claim due invoices so overlapping cron runs never poll the
-- same invoice twice. Pushing next_check_at forward by the minimum interval is what
-- enforces the per-invoice rate limit.
create or replace function public.claim_due_invoices(p_limit int, p_min_interval_seconds int)
returns setof public.invoices
language sql
security definer
set search_path = public
as $$
  update public.invoices i
     set next_check_at = now() + make_interval(secs => p_min_interval_seconds)
   where i.id in (
     select id from public.invoices
      where status = 'pending' and chosen_coin is not null and next_check_at <= now()
      order by next_check_at
      limit p_limit
      for update skip locked
   )
  returning i.*;
$$;

revoke all on function public.claim_due_invoices(int, int) from public, anon, authenticated;
grant execute on function public.claim_due_invoices(int, int) to service_role;
