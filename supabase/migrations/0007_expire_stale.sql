-- Pending invoices past their expiry (+10 min grace for late payments) become expired; swept every 5 minutes.
create or replace function public.expire_stale_invoices() returns integer
language sql security definer set search_path = public as $$
  with u as (
    update public.invoices set status = 'expired'
     where status = 'pending' and expires_at + interval '10 minutes' <= now()
    returning 1)
  select count(*)::int from u;
$$;
revoke all on function public.expire_stale_invoices() from public, anon, authenticated;
select public.expire_stale_invoices();
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule('payfi-expire') where exists (select 1 from cron.job where jobname = 'payfi-expire');
  perform cron.schedule('payfi-expire', '*/5 * * * *', 'select public.expire_stale_invoices()');
exception when others then raise notice 'pg_cron not scheduled: %', sqlerrm;
end $$;
