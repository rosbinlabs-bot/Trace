-- Write rules, stage A. Applied to the live database on 2026-12-30.
-- Only Active users can write; logs are add-only; client logins can only act on their own project plan, raise
-- an issue on it, and add notifications and log entries. Undo: drop the "write guard: ..." policies.

create or replace function public.app_active() returns boolean language sql stable security definer set search_path to 'public'
as $$ select public.is_platform_superadmin() or public.app_bootstrap() or public.app_me() is not null $$;
create or replace function public.app_staff() returns boolean language sql stable security definer set search_path to 'public'
as $$ select public.app_active() and not public.app_is_client() $$;


do $do$
declare
  s text := '(select public.app_staff())'; a text := '(select public.app_active())';
  own text := s||' or ('||a||' and project_id = (select public.app_me()->>''project''))';
  mine text := a||' and lower(user_email) = lower((select auth.jwt()->>''email''))';
  r record;
begin
  for r in
    select t, s as i, s as u, s as d from unnest(array['projects','invoices','monthly_plans','risks','deliverables','change_requests','calendar_events','library_docs','team','app_settings','channel_messages','channel_seen']) t
    union all select 'phase_trees', own, own, s
    union all select 'issues', s||' or ('||a||' and project in (select public.app_visible_project_names()))', s, s
    union all select 'notifications', a, s, s
    union all select 'activity_logs', mine, 'false', 'false'
    union all select 'login_logs', mine, 'false', 'false'
    union all select 'id_counters', 'false', 'false', 'false'
  loop
    execute format('create policy "write guard: insert" on public.%I as restrictive for insert to authenticated with check (%s)', r.t, r.i);
    execute format('create policy "write guard: update" on public.%I as restrictive for update to authenticated using (%s) with check (%s)', r.t, r.u, r.u);
    execute format('create policy "write guard: delete" on public.%I as restrictive for delete to authenticated using (%s)', r.t, r.d);
  end loop;
end $do$;
