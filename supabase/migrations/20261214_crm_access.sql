-- CRM access (2026-12-14). Run ONCE in the Supabase SQL editor, after 20261212_hardening.sql. Safe to run again.
--
-- The CRM lists are stored as admin_data rows keyed 'crm:leads', 'crm:opps', 'crm:contacts', 'crm:clients',
-- 'crm:proposals', 'crm:mous', 'crm:events'. Their files (proposals / MoUs) go in the library-docs bucket with a
-- name starting 'crm-'. This makes the DATABASE enforce what the app already does: only a Super Admin can read or
-- change any of it. Nobody else (staff or clients) can see these rows or files, even by calling the API directly.
--
-- To undo: drop policy "scope: crm rows read/insert/update/delete" on public.admin_data and "scope: crm files" on storage.objects.

create or replace function public.app_is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  with me as (select public.app_me() u)
  select coalesce((
    select u is not null and coalesce(u->>'type','') <> 'Client'
       and coalesce(u->>'permissionOverride',
             (select d.value->>(u->>'designation') from public.admin_data d
               where d.key = 'designationLevel' and d.tenant_id::text = public.current_tenant_id()::text limit 1)) = 'Super Admin'
    from me), false);
$$;
revoke execute on function public.app_is_super_admin() from public, anon;
grant execute on function public.app_is_super_admin() to authenticated;

-- admin_data: crm rows are invisible and untouchable unless Super Admin (restrictive = applies on top of every other policy)
drop policy if exists "scope: crm rows read" on public.admin_data;
create policy "scope: crm rows read" on public.admin_data as restrictive for select to authenticated
  using (key not like 'crm:%' or (select public.app_is_super_admin()));
drop policy if exists "scope: crm rows insert" on public.admin_data;
create policy "scope: crm rows insert" on public.admin_data as restrictive for insert to authenticated
  with check (key not like 'crm:%' or (select public.app_is_super_admin()));
drop policy if exists "scope: crm rows update" on public.admin_data;
create policy "scope: crm rows update" on public.admin_data as restrictive for update to authenticated
  using (key not like 'crm:%' or (select public.app_is_super_admin()))
  with check (key not like 'crm:%' or (select public.app_is_super_admin()));
drop policy if exists "scope: crm rows delete" on public.admin_data;
create policy "scope: crm rows delete" on public.admin_data as restrictive for delete to authenticated
  using (key not like 'crm:%' or (select public.app_is_super_admin()));

-- The ordinary admin_data write policies only cover some staff; make sure a Super Admin can also write 'crm:%' rows.
drop policy if exists "crm rows writable by super admin (insert)" on public.admin_data;
create policy "crm rows writable by super admin (insert)" on public.admin_data for insert to authenticated
  with check (key like 'crm:%' and tenant_id::text = public.current_tenant_id()::text and (select public.app_is_super_admin()));
drop policy if exists "crm rows writable by super admin (update)" on public.admin_data;
create policy "crm rows writable by super admin (update)" on public.admin_data for update to authenticated
  using (key like 'crm:%' and tenant_id::text = public.current_tenant_id()::text and (select public.app_is_super_admin()))
  with check (key like 'crm:%' and tenant_id::text = public.current_tenant_id()::text and (select public.app_is_super_admin()));

-- Files: CRM files live under '<tenant>/crm-...' in library-docs
drop policy if exists "scope: crm files" on storage.objects;
create policy "scope: crm files" on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'library-docs' or name not like '%/crm-%' or (select public.app_is_super_admin()));
