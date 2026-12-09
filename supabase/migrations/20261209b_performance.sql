-- Database performance pass (2026-12-09). Safe to run more than once. Run in the Supabase SQL editor AFTER
-- 20261209_project_scoped_rls.sql.
--
-- 1) Faster security rules. The scoping policies called their helper functions once per ROW. Wrapping a call
--    as (select fn()) makes Postgres evaluate it once per QUERY, which matters most for Realtime (every
--    change event is checked against every subscriber's policy). The visible-project lookup also now
--    resolves the signed-in user once instead of several times per project.
-- 2) Indexes for the exact filters and sort orders the app uses (tenant, project, created_at). Each one is
--    created only if the table and columns exist, so a missing/renamed column cannot fail the script.

-- ---------- 1. helper: resolve the user once ----------
create or replace function public.app_visible_project_ids() returns setof text
language sql stable security definer set search_path = public as $$
  with me as materialized (select public.app_me() u, public.app_is_admin() adm),
  flags as materialized (select u, adm, (coalesce(u->>'type','') = 'Client') as is_client from me)
  select p.id::text from public.projects p cross join flags f
  where p.tenant_id::text = public.current_tenant_id()::text
    and ( f.adm
       or ( f.is_client and p.id::text = f.u->>'project' )
       or ( f.u is not null and not f.is_client and (
              exists (select 1 from jsonb_array_elements(coalesce(to_jsonb(p.team),'[]'::jsonb)) t where t->>'name' = f.u->>'name')
           or coalesce(to_jsonb(p.guests),'[]'::jsonb) ? (f.u->>'name') ) ) );
$$;
revoke execute on function public.app_visible_project_ids() from public, anon;
grant execute on function public.app_visible_project_ids() to authenticated;

-- ---------- 1b. policies, evaluated once per query ----------
do $$ declare t text; c text;
begin
  for t, c in values ('phase_trees','project_id'),('monthly_plans','project_id'),('invoices','project_id'),('channel_seen','project_id')
  loop
    execute format('drop policy if exists "scope: project rows" on public.%I', t);
    execute format($f$create policy "scope: project rows" on public.%I as restrictive for select to authenticated
      using ((select public.app_bootstrap()) or (select public.app_is_admin()) or %I::text in (select public.app_visible_project_ids()))$f$, t, c);
  end loop;
end $$;

drop policy if exists "scope: project rows" on public.projects;
create policy "scope: project rows" on public.projects as restrictive for select to authenticated
  using ((select public.app_bootstrap()) or (select public.app_is_admin()) or id::text in (select public.app_visible_project_ids()));

do $$ declare t text;
begin
  foreach t in array array['risks','issues','deliverables']
  loop
    execute format('drop policy if exists "scope: project rows" on public.%I', t);
    execute format($f$create policy "scope: project rows" on public.%I as restrictive for select to authenticated
      using ((select public.app_bootstrap()) or (select public.app_is_admin())
             or (not (select public.app_is_client()) and project in (select public.app_visible_project_names())))$f$, t);
  end loop;
end $$;

drop policy if exists "scope: project rows" on public.calendar_events;
create policy "scope: project rows" on public.calendar_events as restrictive for select to authenticated
  using ((select public.app_bootstrap()) or (select public.app_is_admin())
         or (not (select public.app_is_client()) and (select public.app_me()) is not null
             and (coalesce(project,'') in ('','General') or project in (select public.app_visible_project_names()))));

do $$ declare t text;
begin
  foreach t in array array['change_requests','library_docs','team']
  loop
    execute format('drop policy if exists "scope: staff only" on public.%I', t);
    execute format($f$create policy "scope: staff only" on public.%I as restrictive for select to authenticated
      using ((select public.app_bootstrap()) or (select public.app_is_admin()) or (not (select public.app_is_client()) and (select public.app_me()) is not null))$f$, t);
  end loop;
end $$;

drop policy if exists "scope: project rows" on public.channel_messages;
create policy "scope: project rows" on public.channel_messages as restrictive for select to authenticated
  using ((select public.app_bootstrap()) or (select public.app_is_admin())
         or (not (select public.app_is_client()) and (
               payload->>'projectId' in (select public.app_visible_project_ids())
            or payload->>'project'   in (select public.app_visible_project_names()))));

drop policy if exists "scope: project rows" on public.notifications;
create policy "scope: project rows" on public.notifications as restrictive for select to authenticated
  using ((select public.app_bootstrap()) or (select public.app_is_admin())
         or (coalesce(payload->>'audience','') <> 'admins' and (
               payload->>'projectId' in (select public.app_visible_project_ids())
            or ((payload->>'projectId') is null and payload->>'project' in (select public.app_visible_project_names()))
            or (not (select public.app_is_client()) and (select public.app_me()) is not null
                and coalesce(payload->>'projectId','')='' and coalesce(payload->>'project','') in ('','General')))));

drop policy if exists "scope: client keys" on public.admin_data;
create policy "scope: client keys" on public.admin_data as restrictive for select to authenticated
  using (not (select public.app_is_client())
         or ( key not in ('users','billing','budgetTargets','productivity')
              and ( key not like 'cf:%' or split_part(key,':',2) = (select public.app_me())->>'project' ) ));

-- ---------- 2. indexes ----------
create or replace function pg_temp.ensure_index(idx text, tbl text, cols text[], expr text) returns void
language plpgsql as $$
declare c text; ok boolean := to_regclass('public.'||tbl) is not null;
begin
  if not ok then raise notice 'skip % (no table %)', idx, tbl; return; end if;
  foreach c in array cols loop
    if not exists (select 1 from information_schema.columns where table_schema='public' and table_name=tbl and column_name=split_part(c,' ',1)) then
      raise notice 'skip % (no column % on %)', idx, c, tbl; return;
    end if;
  end loop;
  execute format('create index if not exists %I on public.%I (%s)', idx, tbl, expr);
end $$;

select pg_temp.ensure_index('ix_projects_tenant',          'projects',          array['tenant_id','created_at'], 'tenant_id, created_at');
select pg_temp.ensure_index('ix_phase_trees_tenant_proj',  'phase_trees',       array['tenant_id','project_id'], 'tenant_id, project_id');
select pg_temp.ensure_index('ix_monthly_plans_tenant_proj','monthly_plans',     array['tenant_id','project_id','month'], 'tenant_id, project_id, month');
select pg_temp.ensure_index('ix_invoices_tenant_proj',     'invoices',          array['tenant_id','project_id'], 'tenant_id, project_id');
select pg_temp.ensure_index('ix_risks_tenant_proj',        'risks',             array['tenant_id','project'], 'tenant_id, project');
select pg_temp.ensure_index('ix_issues_tenant_proj',       'issues',            array['tenant_id','project'], 'tenant_id, project');
select pg_temp.ensure_index('ix_deliverables_tenant_proj', 'deliverables',      array['tenant_id','project'], 'tenant_id, project');
select pg_temp.ensure_index('ix_calendar_tenant_date',     'calendar_events',   array['tenant_id','event_date'], 'tenant_id, event_date');
select pg_temp.ensure_index('ix_channel_msgs_tenant_time', 'channel_messages',  array['tenant_id','created_at'], 'tenant_id, created_at desc');
select pg_temp.ensure_index('ix_notifications_tenant_time','notifications',     array['tenant_id','created_at'], 'tenant_id, created_at desc');
select pg_temp.ensure_index('ix_admin_data_tenant_key',    'admin_data',        array['tenant_id','key'], 'tenant_id, key');
select pg_temp.ensure_index('ix_channel_seen_tenant_proj', 'channel_seen',      array['tenant_id','project_id'], 'tenant_id, project_id');
select pg_temp.ensure_index('ix_activity_logs_time',       'activity_logs',     array['tenant_id','created_at'], 'tenant_id, created_at desc');
select pg_temp.ensure_index('ix_login_logs_time',          'login_logs',        array['tenant_id','created_at'], 'tenant_id, created_at desc');
select pg_temp.ensure_index('ix_push_subs_user',           'push_subscriptions',array['tenant_id','user_email'], 'tenant_id, lower(user_email)');

analyze;

-- Optional check afterwards (nothing should read "Seq Scan" on a big table for these):
--   explain analyze select * from public.invoices where tenant_id = '<your tenant id>';
