-- Project-level data scoping, enforced in the database (audit 2026-12-09).
-- Until now Realtime/REST gave every signed-in user of a tenant every project's rows; only the React
-- app hid them. This adds RESTRICTIVE select policies (ANDed with the existing tenant policies, so
-- nothing is dropped and write policies are untouched). Roll back by dropping the policies named
-- "scope: ..." (see bottom).
--
-- DEPLOY ORDER: 1) push the frontend (db.ts now calls client_visible_users) and let Vercel finish,
-- 2) THEN run this whole file once in the Supabase SQL editor (project eqnfgixhzyvxfdpoijwt).
-- Edge functions use the service role and are not affected.
--
-- Who sees what (mirrors deriveRole / staffVisibleProjects in src/shared.tsx):
--   admin   = Super Admin level, or Admin level that is not a Strategic Lead / Project Head -> all rows
--   staff   = projects where they are on `team` or `guests` (matched by name)
--   client  = only the project whose id is on their user record; no org-wide tables
--   no active user record (pending/deactivated) = nothing project-level
--   brand-new tenant with no users yet = unrestricted (bootstrap), so the first admin isn't locked out

-- ---------- helpers ----------
create or replace function public.app_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select u from public.admin_data a cross join lateral jsonb_array_elements(a.value) u
  where a.key='users' and jsonb_typeof(a.value)='array'
    and a.tenant_id::text = public.current_tenant_id()::text
    and lower(u->>'email') = lower(auth.jwt()->>'email')
    and u->>'status'='Active'
  limit 1;
$$;

create or replace function public.app_bootstrap() returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.admin_data a
    where a.key='users' and jsonb_typeof(a.value)='array' and jsonb_array_length(a.value) > 0
      and a.tenant_id::text = public.current_tenant_id()::text);
$$;

create or replace function public.app_is_client() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.app_me()->>'type','') = 'Client';
$$;

create or replace function public.app_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  with me as (select public.app_me() u),
  lvl as (select coalesce(me.u->>'permissionOverride',
            (select d.value->>(me.u->>'designation') from public.admin_data d
             where d.key='designationLevel' and d.tenant_id::text = public.current_tenant_id()::text limit 1)) l, me.u
          from me)
  select coalesce((select u is not null and coalesce(u->>'type','')<>'Client'
           and (l='Super Admin' or (coalesce(u->>'designation','') not in ('Strategic Lead','Project Head') and l='Admin'))
         from lvl), false);
$$;

-- Project ids the caller may see (admins: every project in the tenant).
create or replace function public.app_visible_project_ids() returns setof text
language sql stable security definer set search_path = public as $$
  select p.id::text from public.projects p
  where p.tenant_id::text = public.current_tenant_id()::text
    and ( public.app_is_admin()
       or ( public.app_is_client() and p.id::text = public.app_me()->>'project' )
       or ( not public.app_is_client() and public.app_me() is not null and (
              exists (select 1 from jsonb_array_elements(coalesce(to_jsonb(p.team),'[]'::jsonb)) t
                      where t->>'name' = public.app_me()->>'name')
           or coalesce(to_jsonb(p.guests),'[]'::jsonb) ? (public.app_me()->>'name') ) ) );
$$;

create or replace function public.app_visible_project_names() returns setof text
language sql stable security definer set search_path = public as $$
  select p.name from public.projects p where p.id::text in (select public.app_visible_project_ids());
$$;

-- What a client receives instead of the full 'users' list: themselves + their project's people.
create or replace function public.client_visible_users() returns jsonb
language sql stable security definer set search_path = public as $$
  with a as (select value v from public.admin_data
             where key='users' and tenant_id::text = public.current_tenant_id()::text limit 1),
  pr as (select p.* from public.projects p
         where p.tenant_id::text = public.current_tenant_id()::text
           and p.id::text = public.app_me()->>'project')
  select case when public.app_me() is null then '[]'::jsonb else
    coalesce((select jsonb_agg(u - 'password') from a cross join lateral jsonb_array_elements(a.v) u
      where lower(u->>'email') = lower(auth.jwt()->>'email')
         or (u->>'name') in (select t->>'name' from pr cross join lateral jsonb_array_elements(coalesce(to_jsonb(pr.team),'[]'::jsonb)) t)
         or (coalesce(u->>'type','')='Client' and u->>'project' = public.app_me()->>'project')), '[]'::jsonb) end;
$$;

revoke execute on function public.app_me(), public.app_bootstrap(), public.app_is_client(), public.app_is_admin(),
  public.app_visible_project_ids(), public.app_visible_project_names(), public.client_visible_users() from public, anon;
grant execute on function public.app_me(), public.app_bootstrap(), public.app_is_client(), public.app_is_admin(),
  public.app_visible_project_ids(), public.app_visible_project_names(), public.client_visible_users() to authenticated;

-- ---------- policies (select only, restrictive) ----------
-- by project id
do $$ declare t text; c text;
begin
  for t, c in values ('phase_trees','project_id'),('monthly_plans','project_id'),('invoices','project_id'),('channel_seen','project_id')
  loop
    execute format('drop policy if exists "scope: project rows" on public.%I', t);
    execute format($f$create policy "scope: project rows" on public.%I as restrictive for select to authenticated
      using (public.app_bootstrap() or public.app_is_admin() or %I::text in (select public.app_visible_project_ids()))$f$, t, c);
  end loop;
end $$;

-- projects themselves
drop policy if exists "scope: project rows" on public.projects;
create policy "scope: project rows" on public.projects as restrictive for select to authenticated
  using (public.app_bootstrap() or public.app_is_admin() or id::text in (select public.app_visible_project_ids()));

-- keyed by project NAME
do $$ declare t text;
begin
  foreach t in array array['risks','issues','deliverables']
  loop
    execute format('drop policy if exists "scope: project rows" on public.%I', t);
    execute format($f$create policy "scope: project rows" on public.%I as restrictive for select to authenticated
      using (public.app_bootstrap() or public.app_is_admin()
             or (not public.app_is_client() and project in (select public.app_visible_project_names())))$f$, t);
  end loop;
end $$;

-- calendar: project events, plus general events (no project / 'General') for staff
drop policy if exists "scope: project rows" on public.calendar_events;
create policy "scope: project rows" on public.calendar_events as restrictive for select to authenticated
  using (public.app_bootstrap() or public.app_is_admin()
         or (not public.app_is_client() and public.app_me() is not null
             and (coalesce(project,'') in ('','General') or project in (select public.app_visible_project_names()))));

-- org-wide registers with no project field: staff only (never clients / inactive accounts)
do $$ declare t text;
begin
  foreach t in array array['change_requests','library_docs','team']
  loop
    execute format('drop policy if exists "scope: staff only" on public.%I', t);
    execute format($f$create policy "scope: staff only" on public.%I as restrictive for select to authenticated
      using (public.app_bootstrap() or public.app_is_admin() or (not public.app_is_client() and public.app_me() is not null))$f$, t);
  end loop;
end $$;

-- Ping messages: payload has projectId (or project name)
drop policy if exists "scope: project rows" on public.channel_messages;
create policy "scope: project rows" on public.channel_messages as restrictive for select to authenticated
  using (public.app_bootstrap() or public.app_is_admin()
         or (not public.app_is_client() and (
               payload->>'projectId' in (select public.app_visible_project_ids())
            or payload->>'project'   in (select public.app_visible_project_names()))));

-- notifications: own-project ones; org-wide notices to staff only; admin-audience ones to admins only
drop policy if exists "scope: project rows" on public.notifications;
create policy "scope: project rows" on public.notifications as restrictive for select to authenticated
  using (public.app_bootstrap() or public.app_is_admin()
         or (coalesce(payload->>'audience','') <> 'admins' and (
               payload->>'projectId' in (select public.app_visible_project_ids())
            or (payload->>'projectId') is null and payload->>'project' in (select public.app_visible_project_names())
            or (not public.app_is_client() and public.app_me() is not null
                and coalesce(payload->>'projectId','')='' and coalesce(payload->>'project','') in ('','General')))));

-- admin_data: clients lose the account list (served via client_visible_users), billing, budget and
-- productivity keys, and other projects' feedback rows. Staff/admins unchanged.
drop policy if exists "scope: client keys" on public.admin_data;
create policy "scope: client keys" on public.admin_data as restrictive for select to authenticated
  using (not public.app_is_client()
         or ( key not in ('users','billing','budgetTargets','productivity')
              and ( key not like 'cf:%' or split_part(key,':',2) = public.app_me()->>'project' ) ));

-- ---------- check ----------
-- Restrictive policies only bite on tables that have row level security ON. This lists any scoped
-- table where it is OFF (should return no rows). If it does, tell me -- do not just enable RLS, since a
-- table with RLS on and no permissive policy would lock everyone out.
select c.relname as table_without_rls from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' and not c.relrowsecurity
  and c.relname in ('projects','phase_trees','monthly_plans','invoices','channel_seen','risks','issues','deliverables',
                    'calendar_events','change_requests','library_docs','team','channel_messages','notifications','admin_data');

-- ---------- rollback ----------
-- do $$ declare r record; begin
--   for r in select schemaname, tablename, policyname from pg_policies
--            where policyname like 'scope: %' loop
--     execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
--   end loop; end $$;

-- NOT covered here: Storage buckets (phase-docs, library-docs, chat-files) are keyed by document id,
-- not project, so storage.objects can't be project-scoped without changing upload paths. Files are only
-- reachable via short-lived signed URLs, and a user must first see the row that holds the path.
