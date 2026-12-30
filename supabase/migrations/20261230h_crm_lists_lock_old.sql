-- Fix 4, step 4: the other old CRM lists become read-only backups (same as crm:leads).
drop trigger crm_list_mirror on public.admin_data;
drop function public.crm_list_mirror();

-- A tab still running the old app gets "A change was not saved" with a Reload button.
create or replace function public.crm_leads_old_list_locked() returns trigger language plpgsql as $$
begin
  raise exception 'permission denied: CRM records moved, reload the page' using errcode = '42501';
end $$;
drop trigger crm_leads_old_list_locked on public.admin_data;
create trigger crm_old_lists_locked before insert or update on public.admin_data
  for each row when (new.key in ('crm:leads','crm:opps','crm:contacts','crm:clients','crm:proposals','crm:mous','crm:events'))
  execute function public.crm_leads_old_list_locked();
