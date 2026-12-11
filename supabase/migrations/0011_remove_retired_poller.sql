-- Optional cleanup (not applied automatically): the background poller was retired in 0006.
-- Removes its leftover functions and the stored shared secret. Review before applying.
drop function if exists public.invoke_poller();
drop function if exists public.claim_due_invoices(int, int);
delete from vault.secrets where name in ('payoria_poller_url', 'payoria_cron_secret');
