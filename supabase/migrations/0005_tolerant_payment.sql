-- Record what was actually received, and let an invoice be marked paid on a slightly-over payment
-- ONLY when no other locked, unexpired invoice is waiting on the same address (checked atomically).
alter table public.invoices add column if not exists amount_received_base numeric(40, 0);

create or replace function public.mark_paid_sole_invoice(p_invoice uuid, p_tx text, p_received numeric)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_done boolean;
begin
  update public.invoices i
     set status = 'paid', paid_at = now(), tx_hash = p_tx, amount_received_base = p_received, check_failures = 0
   where i.id = p_invoice
     and i.status = 'pending'
     and i.chosen_coin is not null
     and not exists (
       select 1 from public.invoices o
        where o.id <> i.id
          and o.status = 'pending'
          and o.chosen_coin is not null
          and o.coin_address = i.coin_address
          and o.expires_at > now()
     )
  returning true into v_done;
  return coalesce(v_done, false);
end;
$$;

revoke all on function public.mark_paid_sole_invoice(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.mark_paid_sole_invoice(uuid, text, numeric) to service_role;
