-- Hardening pass (2026-12-12). Run ONCE in the Supabase SQL editor, after the earlier scripts. Safe to run again.
--
--  1. Client attachment lock enforced in the DATABASE: a client can only open a milestone / sub task file when that item is
--     Completed or Implemented (until now only the app hid the button). Clients also lose access to the staff-only file
--     buckets (library-docs, chat-files, risk-docs).
--  2. Strategic Leads and Project Heads (L1/L2) can read every project's rows, so Incentives (and other leadership views)
--     are complete for them. Everyone else stays limited to the projects they are on. Screens still show an L2 only the
--     projects they are tagged on; this only widens what the database will hand them.
--  3. Error Log: lets signed-in staff save 'err:<hash>' rows (shown to Super Admins in Administration -> Error Log).
--
-- To undo 2: re-run the app_visible_project_ids() definition in 20261209b_performance.sql.
-- To undo 1: drop policy "scope: client file access" on storage.objects;

-- ---------- 1. attachment lock ----------
create or replace function public.client_can_read_phase_doc(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.phase_trees t
    cross join lateral jsonb_array_elements(case when jsonb_typeof(t.tree) = 'array' then t.tree else '[]'::jsonb end) ph
    cross join lateral jsonb_array_elements(coalesce(ph->'milestones','[]'::jsonb)) ms
    where t.tenant_id::text = public.current_tenant_id()::text
      and t.project_id::text = public.app_me()->>'project'
      and (
        ( ms->>'status' in ('Completed','Implemented')
          and exists (select 1 from jsonb_array_elements(coalesce(ms->'docs','[]'::jsonb)) d where d->>'path' = p_name) )
        or exists (
          select 1 from jsonb_array_elements(coalesce(ms->'subtasks','[]'::jsonb)) st
          where st->>'status' in ('Completed','Implemented')
            and exists (select 1 from jsonb_array_elements(coalesce(st->'docs','[]'::jsonb)) d where d->>'path' = p_name) )
      )
  );
$$;
revoke execute on function public.client_can_read_phase_doc(text) from public, anon;
grant execute on function public.client_can_read_phase_doc(text) to authenticated;

drop policy if exists "scope: client file access" on storage.objects;
create policy "scope: client file access" on storage.objects as restrictive for select to authenticated
  using (
    not (select public.app_is_client())
    or ( bucket_id = 'phase-docs' and public.client_can_read_phase_doc(name) )
  );

-- ---------- 2. leadership (L1/L2) can read every project ----------
create or replace function public.app_my_level() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
           nullif(x.u->>'level',''),
           (select d.value->>(x.u->>'designation') from public.admin_data d
             where d.key = 'designationHierarchyLevel' and d.tenant_id::text = public.current_tenant_id()::text limit 1),
           case x.u->>'designation' when 'Strategic Lead' then 'L1' when 'Project Head' then 'L2'
                when 'Project Manager' then 'L3' when 'BD' then 'L3' when 'Associate' then 'L4' end,
           '')
  from (select public.app_me() u) x;
$$;
revoke execute on function public.app_my_level() from public, anon;
grant execute on function public.app_my_level() to authenticated;

create or replace function public.app_visible_project_ids() returns setof text
language sql stable security definer set search_path = public as $$
  with me as materialized (select public.app_me() u, public.app_is_admin() adm, public.app_my_level() lvl),
  flags as materialized (select u, adm, lvl, (coalesce(u->>'type','') = 'Client') as is_client from me)
  select p.id::text from public.projects p cross join flags f
  where p.tenant_id::text = public.current_tenant_id()::text
    and ( f.adm
       or ( f.u is not null and not f.is_client and f.lvl in ('L1','L2') )
       or ( f.is_client and p.id::text = f.u->>'project' )
       or ( f.u is not null and not f.is_client and (
              exists (select 1 from jsonb_array_elements(coalesce(to_jsonb(p.team),'[]'::jsonb)) t where t->>'name' = f.u->>'name')
           or coalesce(to_jsonb(p.guests),'[]'::jsonb) ? (f.u->>'name') ) ) );
$$;
revoke execute on function public.app_visible_project_ids() from public, anon;
grant execute on function public.app_visible_project_ids() to authenticated;

-- ---------- 3. error log rows ----------
drop policy if exists "incentive rows writable by active staff (insert)" on public.admin_data;
create policy "incentive rows writable by active staff (insert)" on public.admin_data
  for insert to authenticated
  with check ((key like 'inc:%' or key like 'onsite:%' or key like 'err:%') and tenant_id::text = public.current_tenant_id()::text and (select public.can_write_incentives()));

drop policy if exists "incentive rows writable by active staff (update)" on public.admin_data;
create policy "incentive rows writable by active staff (update)" on public.admin_data
  for update to authenticated
  using      ((key like 'inc:%' or key like 'onsite:%' or key like 'err:%') and tenant_id::text = public.current_tenant_id()::text and (select public.can_write_incentives()))
  with check ((key like 'inc:%' or key like 'onsite:%' or key like 'err:%') and tenant_id::text = public.current_tenant_id()::text and (select public.can_write_incentives()));

drop policy if exists "scope: client keys" on public.admin_data;
create policy "scope: client keys" on public.admin_data as restrictive for select to authenticated
  using (not (select public.app_is_client())
         or ( key not in ('users','billing','budgetTargets','productivity','incentiveSettings')
              and key not like 'inc:%'
              and key not like 'onsite:%'
              and key not like 'err:%'
              and ( key not like 'cf:%' or split_part(key,':',2) = (select public.app_me())->>'project' ) ));
