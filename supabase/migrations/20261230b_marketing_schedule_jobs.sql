-- Run ONCE, after the marketing functions are deployed. Replace PASTE_CRON_SECRET with the value saved as the CRON_SECRET secret.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('mkt-publish', '*/5 * * * *', $$ select net.http_post(
  url := 'https://eqnfgixhzyvxfdpoijwt.supabase.co/functions/v1/mkt-publish',
  headers := '{"content-type":"application/json","x-cron-secret":"PASTE_CRON_SECRET"}'::jsonb, body := '{}'::jsonb) $$);
select cron.schedule('mkt-sync', '30 */6 * * *', $$ select net.http_post(
  url := 'https://eqnfgixhzyvxfdpoijwt.supabase.co/functions/v1/mkt-sync',
  headers := '{"content-type":"application/json","x-cron-secret":"PASTE_CRON_SECRET"}'::jsonb, body := '{"action":"sync"}'::jsonb, timeout_milliseconds := 60000) $$);
