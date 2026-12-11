-- Security hardening from the Payfi audit.

-- 1) payment_links is only ever touched by edge functions (service role). RLS already blocked the Data API, but
--    anon/authenticated also held table privileges. Remove them (defense in depth).
revoke all on public.payment_links from anon, authenticated;

-- 2) A slightly-over payment may only settle an invoice when NO other pending invoice waits on the same address.
--    The old rule ignored invoices whose lock window had just passed, but those can still be paid for another
--    10 minutes (grace), so a later invoice could be credited with their customer's payment. Pending is swept to
--    expired by expire_stale_invoices, so "status = pending" is the right test.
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
     )
  returning true into v_done;
  return coalesce(v_done, false);
end;
$$;
revoke all on function public.mark_paid_sole_invoice(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.mark_paid_sole_invoice(uuid, text, numeric) to service_role;
