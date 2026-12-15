-- Department gate in the database (2026-12-15). Run ONCE in the Supabase SQL editor, after 20261215f_staffing_worklog.sql. Safe to run again.
--
-- Until now, "Menu follows department mapping" only hid Staffing and CRM in the app. The database still let anyone with a matching
-- designation or level read those rows. This makes the database follow the same department tags:
--   * Switch OFF (Roles & Permissions -> Overview & switch): nothing changes.
--   * Switch ON: a person who is not tagged to Staffing gets no rights on Staffing rows ('staff:...'), and a person who is not tagged to
--     Business Development gets none on CRM rows ('crm:...'). Super Admin is always allowed.
-- "Tagged" uses the same rules as the app: a named member, a mapped designation, or the person's Department in Administration -> Users.
-- The existing table-based rights (app_staff_rank / app_crm_rank) still decide View / Edit / Full for people who are tagged.
-- To undo: run 20261215f_staffing_worklog.sql again (it puts back the Staffing function) and the app_crm_rank block of 20261214d_crm_roles.sql.
-- The functions are replaced in place (same name), so the existing policies keep using them.

create or replace function public.app_in_dept(d text) returns boolean
language sql stable security definer set search_path = public as $$
  with me as (select public.app_me() u),
  cfg as (select x.value v from public.admin_data x where x.key = 'deptMap' and x.tenant_id::text = public.current_tenant_id()::text limit 1),
  who as (select lower(coalesce(me.u->>'email','')) em, lower(trim(coalesce(me.u->>'designation',''))) des, lower(trim(coalesce(me.u->>'dept',''))) dp from me)
  select case
    when public.app_is_super_admin() then true
    when not coalesce((select (v->>'enabled')::boolean from cfg), false) then true
    when (select u from me) is null or coalesce((select u from me)->>'type','') = 'Client' then false
    when exists (select 1 from cfg, jsonb_array_elements(case when jsonb_typeof(cfg.v->'excluded') = 'array' then cfg.v->'excluded' else '[]'::jsonb end) e, who
                 where e->>'deptId' = d and lower(coalesce(e->>'email','')) = who.em) then false
    else coalesce(
      exists (select 1 from cfg, jsonb_array_elements(case when jsonb_typeof(cfg.v->'members') = 'array' then cfg.v->'members' else '[]'::jsonb end) m, who
              where m->>'deptId' = d and lower(coalesce(m->>'email','')) = who.em)
      or exists (select 1 from cfg, who, jsonb_object_keys(case when jsonb_typeof(cfg.v->'designations'->d) = 'object' then cfg.v->'designations'->d else '{}'::jsonb end) k
                 where lower(trim(k)) = who.des and who.des <> '')
      or exists (select 1 from cfg, who
                 where who.dp <> '' and (
                   exists (select 1 from jsonb_array_elements(case when jsonb_typeof(cfg.v->'departments') = 'array' then cfg.v->'departments' else '[]'::jsonb end) dd
                           where dd->>'id' = d and lower(trim(coalesce(dd->>'name',''))) = who.dp)
                   or (d = 'staffing' and who.dp ~ 'staffing')
                   or (d = 'bd' and who.dp ~ '(^|[^a-z])bd([^a-z]|$)|business development'))),
      false)
  end;
$$;
revoke execute on function public.app_in_dept(text) from public, anon;
grant execute on function public.app_in_dept(text) to authenticated;

-- Staffing: the same function as in 20261215f, with the department gate added right after the Super Admin check.
create or replace function public.app_staff_rank(sect text) returns int
language sql stable security definer set search_path = public as $$
  with me as (select public.app_me() u, public.app_my_level() lvl),
  cfg as (select d.value v from public.admin_data d where d.key = 'staffAccess' and d.tenant_id::text = public.current_tenant_id()::text limit 1)
  select case
    when public.app_is_super_admin() then 3
    when (select u from me) is null or coalesce((select u from me)->>'type','') = 'Client' then 0
    when not public.app_in_dept('staffing') then 0
    when (select jsonb_typeof(v->'rules') from cfg) = 'array' then coalesce((
        select max(case when sect = 'worklog'
          then (select case when max(case lower(coalesce(kv.value,'')) when 'full' then 3 when 'edit' then 2 when 'view' then 1 else 0 end) >= 1 then 2 else 0 end
                from jsonb_each_text(coalesce(r->'rights','{}'::jsonb)) kv)
          else case lower(coalesce(r->'rights'->>sect,'')) when 'full' then 3 when 'edit' then 2 when 'view' then 1 else 0 end end)
        from jsonb_array_elements((select v->'rules' from cfg)) r, me
        where (r->>'kind' = 'designation' and lower(trim(r->>'name')) = lower(trim(coalesce(me.u->>'designation',''))))
           or (r->>'kind' = 'level' and r->>'name' = me.lvl)), 0)
    else case when exists (select 1 from me where me.lvl in ('L1','L2')) then (case when sect = 'worklog' then 2 else 1 end) else 0 end
  end;
$$;
revoke execute on function public.app_staff_rank(text) from public, anon;
grant execute on function public.app_staff_rank(text) to authenticated;

-- CRM: the same function as in 20261214d, with the department gate (Business Development) added after the Super Admin check.
create or replace function public.app_crm_rank(sect text) returns int
language sql stable security definer set search_path = public as $$
  with me as (select public.app_me() u, public.app_my_level() lvl),
  cfg as (select d.value v from public.admin_data d where d.key = 'crmAccess' and d.tenant_id::text = public.current_tenant_id()::text limit 1)
  select case
    when public.app_is_super_admin() then 3
    when (select u from me) is null or coalesce((select u from me)->>'type','') = 'Client' then 0
    when not public.app_in_dept('bd') then 0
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
