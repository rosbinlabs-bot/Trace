-- SUPERSEDED by 20261214d_crm_roles.sql. Do NOT run this file; run 20261214d instead.
-- CRM view access (2026-12-14). Run ONCE in the Supabase SQL editor, after 20261214_crm_access.sql and
-- 20261212_hardening.sql. Safe to run again.
--
-- Super Admin can still read and change CRM. Now people in the "CRM access" list (Administration -> Roles & Permissions)
-- can READ it too: by designation (default BD, HR, Accounts) or by hierarchy level (default L1, L2). Writes stay Super Admin only.

create or replace function public.app_can_view_crm() returns boolean
language sql stable security definer set search_path = public as $$
  with cfg as (
    select coalesce(d.value->'designations', '["BD","HR","Accounts"]'::jsonb) as des,
           coalesce(d.value->'levels', '["L1","L2"]'::jsonb) as lv
    from (select 1) x
    left join public.admin_data d on d.key = 'crmAccess' and d.tenant_id::text = public.current_tenant_id()::text
  )
  select coalesce((
    select public.app_is_super_admin()
        or ( m.u is not null and coalesce(m.u->>'type','') <> 'Client' and (
               exists (select 1 from jsonb_array_elements_text(cfg.des) t where lower(trim(t)) = lower(trim(coalesce(m.u->>'designation',''))))
            or exists (select 1 from jsonb_array_elements_text(cfg.lv)  t where t = public.app_my_level()) ) )
    from (select public.app_me() u) m, cfg limit 1), false);
$$;
revoke execute on function public.app_can_view_crm() from public, anon;
grant execute on function public.app_can_view_crm() to authenticated;

-- Reading CRM rows and files: Super Admin or anyone in the CRM access list (still restrictive: applies on top of other rules)
drop policy if exists "scope: crm rows read" on public.admin_data;
create policy "scope: crm rows read" on public.admin_data as restrictive for select to authenticated
  using (key not like 'crm:%' or (select public.app_can_view_crm()));

drop policy if exists "scope: crm files" on storage.objects;
create policy "scope: crm files" on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'library-docs' or name not like '%/crm-%' or (select public.app_can_view_crm()));

-- The ordinary admin_data read policy may only let some staff read rows; make sure CRM viewers can read 'crm:%' rows.
drop policy if exists "crm rows readable by crm viewers" on public.admin_data;
create policy "crm rows readable by crm viewers" on public.admin_data for select to authenticated
  using (key like 'crm:%' and tenant_id::text = public.current_tenant_id()::text and (select public.app_can_view_crm()));

-- Writes are unchanged: only a Super Admin (policies from 20261214_crm_access.sql).
-- To undo: re-run the "scope: crm rows read" and "scope: crm files" policies from 20261214_crm_access.sql and
-- drop policy "crm rows readable by crm viewers" on public.admin_data.
