-- Payoria is SOL-only. The coin enum keeps its old values (dropping enum values is destructive),
-- but the database now refuses anything other than SOL.
delete from public.merchant_addresses where coin <> 'SOL';
alter table public.merchant_addresses add constraint merchant_addresses_sol_only check (coin = 'SOL');
alter table public.invoices add constraint invoices_sol_only check (chosen_coin is null or chosen_coin = 'SOL');
