-- Staffing: Client Report page (2026-12-15). Run ONCE in the Supabase SQL editor, after 20261215b_staffing_pages.sql. Safe to run again.
-- Maps the new Client Report list ('staff:reports') to its page so the roles table protects it in the database.
create or replace function public.staff_section(k text) returns text language sql immutable as $$
  select case k
    when 'staff:clients' then 'clients' when 'staff:onboarding' then 'onboarding' when 'staff:config' then 'onboarding'
    when 'staff:openings' then 'hiring' when 'staff:moves' then 'deployment'
    when 'staff:visits' then 'visits' when 'staff:visitplans' then 'visits'
    when 'staff:payrolls' then 'payrolls'
    when 'staff:invoices' then 'billing' when 'staff:receipts' then 'billing'
    when 'staff:reports' then 'report'
    else '' end;
$$;
