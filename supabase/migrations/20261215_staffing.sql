-- Staffing (contract labour) roles & permissions (2026-12-15). Run ONCE in the Supabase SQL editor, after 20261214d_crm_roles.sql.
-- Safe to run again.
--
-- Administration -> Roles & Permissions -> "Staffing roles & permissions" is saved as admin_data row 'staffAccess' (a list of rules:
-- a designation or a hierarchy level, with None / View / Edit / Full for each Staffing page). This makes the DATABASE follow it:
--   View  -> can read the Staffing rows (keys 'staff:...') and Staffing files
--   Edit  -> can save them (add and change records)
-- Super Admin can always do everything. Until someone saves the table, only L1 and L2 can view Staffing.
-- Deleting a single record (Full) is checked in the app: each Staffing list is stored as one row.

create or replace function public.staff_section(k text) returns text language sql immutable as $$
  select case k when 'staff:clients' then 'clients' when 'staff:onboarding' then 'onboarding' when 'staff:config' then 'onboarding' else '' end;
$$;

-- 0 none, 1 view, 2 edit, 3 full, for the signed-in user on one Staffing page
create or replace function public.app_staff_rank(sect text) returns int
language sql stable security definer set search_path = public as $$
  with me as (select public.app_me() u, public.app_my_level() lvl),
  cfg as (select d.value v from public.admin_data d where d.key = 'staffAccess' and d.tenant_id::text = public.current_tenant_id()::text limit 1)
  select case
    when public.app_is_super_admin() then 3
    when (select u from me) is null or coalesce((select u from me)->>'type','') = 'Client' then 0
    when (select jsonb_typeof(v->'rules') from cfg) = 'array' then coalesce((
        select max(case lower(coalesce(r->'rights'->>sect,'')) when 'full' then 3 when 'edit' then 2 when 'view' then 1 else 0 end)
        from jsonb_array_elements((select v->'rules' from cfg)) r, me
        where (r->>'kind' = 'designation' and lower(trim(r->>'name')) = lower(trim(coalesce(me.u->>'designation',''))))
           or (r->>'kind' = 'level' and r->>'name' = me.lvl)), 0)
    else case when exists (select 1 from me where me.lvl in ('L1','L2')) then 1 else 0 end
  end;
$$;
revoke execute on function public.app_staff_rank(text) from public, anon;
grant execute on function public.app_staff_rank(text) to authenticated;

-- ---- Staffing rows (admin_data keys 'staff:...') ----
drop policy if exists "scope: staff rows read" on public.admin_data;
create policy "scope: staff rows read" on public.admin_data as restrictive for select to authenticated
  using (key not like 'staff:%' or (select public.app_staff_rank(public.staff_section(key))) >= 1);
drop policy if exists "scope: staff rows insert" on public.admin_data;
create policy "scope: staff rows insert" on public.admin_data as restrictive for insert to authenticated
  with check (key not like 'staff:%' or (select public.app_staff_rank(public.staff_section(key))) >= 2);
drop policy if exists "scope: staff rows update" on public.admin_data;
create policy "scope: staff rows update" on public.admin_data as restrictive for update to authenticated
  using (key not like 'staff:%' or (select public.app_staff_rank(public.staff_section(key))) >= 2)
  with check (key not like 'staff:%' or (select public.app_staff_rank(public.staff_section(key))) >= 2);
drop policy if exists "scope: staff rows delete" on public.admin_data;
create policy "scope: staff rows delete" on public.admin_data as restrictive for delete to authenticated
  using (key not like 'staff:%' or (select public.app_is_super_admin()));

drop policy if exists "staff rows readable by staffing viewers" on public.admin_data;
create policy "staff rows readable by staffing viewers" on public.admin_data for select to authenticated
  using (key like 'staff:%' and tenant_id::text = public.current_tenant_id()::text and (select public.app_staff_rank(public.staff_section(key))) >= 1);
drop policy if exists "staff rows writable by staffing editors (insert)" on public.admin_data;
create policy "staff rows writable by staffing editors (insert)" on public.admin_data for insert to authenticated
  with check (key like 'staff:%' and tenant_id::text = public.current_tenant_id()::text and (select public.app_staff_rank(public.staff_section(key))) >= 2);
drop policy if exists "staff rows writable by staffing editors (update)" on public.admin_data;
create policy "staff rows writable by staffing editors (update)" on public.admin_data for update to authenticated
  using (key like 'staff:%' and tenant_id::text = public.current_tenant_id()::text and (select public.app_staff_rank(public.staff_section(key))) >= 2)
  with check (key like 'staff:%' and tenant_id::text = public.current_tenant_id()::text and (select public.app_staff_rank(public.staff_section(key))) >= 2);

-- ---- Staffing files (agreements and onboarding documents in library-docs, name starts 'staff-') ----
drop policy if exists "scope: staff files" on storage.objects;
create policy "scope: staff files" on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'library-docs' or name not like '%/staff-%'
         or greatest((select public.app_staff_rank('clients')), (select public.app_staff_rank('onboarding'))) >= 1);

-- To undo: drop the "scope: staff ..." and "staff rows ..." policies above (Staffing rows then follow the ordinary admin_data rules).
