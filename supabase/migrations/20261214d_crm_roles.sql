-- CRM roles & permissions (2026-12-14). Run ONCE in the Supabase SQL editor, after 20261212_hardening.sql and
-- 20261214_crm_access.sql. Safe to run again. This REPLACES 20261214c_crm_view_access.sql: do not run that one.
--
-- Administration -> Roles & Permissions -> "CRM roles & permissions" is saved as admin_data row 'crmAccess' (a list of rules:
-- a designation or a hierarchy level, with None / View / Edit / Full for each CRM section). This makes the DATABASE follow it:
--   View  -> can read that section's CRM rows (and CRM files for Proposals / MoU)
--   Edit  -> can save that section's CRM rows (add and change records)
-- Super Admin can always do everything. Until someone saves the table, BD, HR, Accounts and L1/L2 can view everything.
-- Deleting a single record (Full) is checked in the app: the CRM lists are stored as one row per section.

create or replace function public.crm_section(k text) returns text language sql immutable as $$
  select case k when 'crm:leads' then 'leads' when 'crm:locations' then 'leads' when 'crm:opps' then 'opps'
                when 'crm:contacts' then 'contacts' when 'crm:clients' then 'clients' when 'crm:proposals' then 'proposals'
                when 'crm:mous' then 'mous' when 'crm:events' then 'calendar' else '' end;
$$;

-- 0 none, 1 view, 2 edit, 3 full, for the signed-in user on one CRM section
create or replace function public.app_crm_rank(sect text) returns int
language sql stable security definer set search_path = public as $$
  with me as (select public.app_me() u, public.app_my_level() lvl),
  cfg as (select d.value v from public.admin_data d where d.key = 'crmAccess' and d.tenant_id::text = public.current_tenant_id()::text limit 1)
  select case
    when public.app_is_super_admin() then 3
    when (select u from me) is null or coalesce((select u from me)->>'type','') = 'Client' then 0
    when (select jsonb_typeof(v->'rules') from cfg) = 'array' then coalesce((
        select max(case lower(coalesce(r->'rights'->>sect,'')) when 'full' then 3 when 'edit' then 2 when 'view' then 1 else 0 end)
        from jsonb_array_elements((select v->'rules' from cfg)) r, me
        where (r->>'kind' = 'designation' and lower(trim(r->>'name')) = lower(trim(coalesce(me.u->>'designation',''))))
           or (r->>'kind' = 'level' and r->>'name' = me.lvl)), 0)
    else case when
         exists (select 1 from jsonb_array_elements_text(coalesce((select v->'designations' from cfg), '["BD","HR","Accounts"]'::jsonb)) t, me
                  where lower(trim(t)) = lower(trim(coalesce(me.u->>'designation',''))))
      or exists (select 1 from jsonb_array_elements_text(coalesce((select v->'levels' from cfg), '["L1","L2"]'::jsonb)) t, me
                  where t = me.lvl)
      then 1 else 0 end
  end;
$$;
revoke execute on function public.app_crm_rank(text) from public, anon;
grant execute on function public.app_crm_rank(text) to authenticated;

-- ---- CRM rows (admin_data keys 'crm:...') ----
drop policy if exists "scope: crm rows read" on public.admin_data;
create policy "scope: crm rows read" on public.admin_data as restrictive for select to authenticated
  using (key not like 'crm:%' or (select public.app_crm_rank(public.crm_section(key))) >= 1);
drop policy if exists "scope: crm rows insert" on public.admin_data;
create policy "scope: crm rows insert" on public.admin_data as restrictive for insert to authenticated
  with check (key not like 'crm:%' or (select public.app_crm_rank(public.crm_section(key))) >= 2);
drop policy if exists "scope: crm rows update" on public.admin_data;
create policy "scope: crm rows update" on public.admin_data as restrictive for update to authenticated
  using (key not like 'crm:%' or (select public.app_crm_rank(public.crm_section(key))) >= 2)
  with check (key not like 'crm:%' or (select public.app_crm_rank(public.crm_section(key))) >= 2);
drop policy if exists "scope: crm rows delete" on public.admin_data;
create policy "scope: crm rows delete" on public.admin_data as restrictive for delete to authenticated
  using (key not like 'crm:%' or (select public.app_is_super_admin()));

drop policy if exists "crm rows readable by crm viewers" on public.admin_data;
create policy "crm rows readable by crm viewers" on public.admin_data for select to authenticated
  using (key like 'crm:%' and tenant_id::text = public.current_tenant_id()::text and (select public.app_crm_rank(public.crm_section(key))) >= 1);
drop policy if exists "crm rows writable by super admin (insert)" on public.admin_data;
drop policy if exists "crm rows writable by super admin (update)" on public.admin_data;
drop policy if exists "crm rows writable by crm editors (insert)" on public.admin_data;
create policy "crm rows writable by crm editors (insert)" on public.admin_data for insert to authenticated
  with check (key like 'crm:%' and tenant_id::text = public.current_tenant_id()::text and (select public.app_crm_rank(public.crm_section(key))) >= 2);
drop policy if exists "crm rows writable by crm editors (update)" on public.admin_data;
create policy "crm rows writable by crm editors (update)" on public.admin_data for update to authenticated
  using (key like 'crm:%' and tenant_id::text = public.current_tenant_id()::text and (select public.app_crm_rank(public.crm_section(key))) >= 2)
  with check (key like 'crm:%' and tenant_id::text = public.current_tenant_id()::text and (select public.app_crm_rank(public.crm_section(key))) >= 2);

-- ---- CRM files (proposal / MoU documents in library-docs, name starts 'crm-') ----
drop policy if exists "scope: crm files" on storage.objects;
create policy "scope: crm files" on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'library-docs' or name not like '%/crm-%'
         or greatest((select public.app_crm_rank('proposals')), (select public.app_crm_rank('mous'))) >= 1);

-- To undo: re-run 20261214_crm_access.sql (puts CRM back to Super Admin only).
