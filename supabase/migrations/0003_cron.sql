-- Schedule the poller every minute with pg_cron + pg_net.
-- The function URL and shared secret are read from Supabase Vault, so no secrets live
-- in this file. Create them once (see README, "Scheduling"):
--   select vault.create_secret('https://<ref>.supabase.co/functions/v1/poll-payments', 'payoria_poller_url');
--   select vault.create_secret('<same value as the CRON_SECRET edge function secret>', 'payoria_cron_secret');
-- Until both exist the job logs a notice and does nothing.
--
-- pg_cron's finest granularity is one minute; the 15-30 s per-invoice limit is enforced
-- by invoices.next_check_at (see claim_due_invoices), not by the schedule.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function public.invoke_poller()
returns void
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  v_url    text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'payoria_poller_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'payoria_cron_secret';
  if v_url is null or v_secret is null then
    raise notice 'payoria poller not configured: missing vault secrets';
    return;
  end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
end;
$$;

revoke all on function public.invoke_poller() from public, anon, authenticated;

select cron.schedule('payoria-poll', '* * * * *', $$select public.invoke_poller()$$);
