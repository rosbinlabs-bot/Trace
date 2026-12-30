-- Fix 4, step 6: the old staffing lists become read-only backups (same as the CRM lists). staff:config stays writable.
drop trigger staff_list_mirror on public.admin_data;
drop function public.staff_list_mirror();

-- A tab still running the old app gets "A change was not saved" with a Reload button.
create function public.staff_old_list_locked() returns trigger language plpgsql as $$
begin
  raise exception 'permission denied: Staffing records moved, reload the page' using errcode = '42501';
end $$;
create trigger staff_old_lists_locked before insert or update on public.admin_data
  for each row when (new.key in ('staff:clients','staff:onboarding','staff:openings','staff:moves','staff:visits',
    'staff:visitplans','staff:payrolls','staff:invoices','staff:receipts','staff:reports','staff:worklog'))
  execute function public.staff_old_list_locked();
