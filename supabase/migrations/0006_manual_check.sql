-- Payments are now checked only when the customer presses "I have paid" (edge function check-payment).
-- Remove the every-minute poller.
do $$ begin
  perform cron.unschedule('payoria-poll');
exception when others then null;
end $$;
