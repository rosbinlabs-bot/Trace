-- PROPOSED, NOT APPLIED. Write rules, stage A (2026-12-30).
-- Adds limits on top of the existing rules; removes nothing. Undo: drop every policy and function created here.
--  1. Only Active users can write.   2. Login and activity logs can be added, never changed or deleted.
--  3. Client logins can only: update their own project's plan (approvals, remarks), raise an issue on it,
--     and add notifications and log entries.

create or replace function public.app_active() returns boolean language sql stable security definer set search_path to 'public'
as $$ select public.is_platform_superadmin() or public.app_bootstrap() or public.app_me() is not null $$;
create or replace function public.app_staff() returns boolean language sql stable security definer set search_path to 'public'
as $$ select public.app_active() and not public.app_is_client() $$;


drop policy if exists "write guard: insert" on public.projects;
create policy "write guard: insert" on public.projects as restrictive for insert to authenticated with check ((select public.app_staff()));

drop policy if exists "write guard: update" on public.projects;
create policy "write guard: update" on public.projects as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.projects;
create policy "write guard: delete" on public.projects as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.invoices;
create policy "write guard: insert" on public.invoices as restrictive for insert to authenticated with check ((select public.app_staff()));

drop policy if exists "write guard: update" on public.invoices;
create policy "write guard: update" on public.invoices as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.invoices;
create policy "write guard: delete" on public.invoices as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.monthly_plans;
create policy "write guard: insert" on public.monthly_plans as restrictive for insert to authenticated with check ((select public.app_staff()));

drop policy if exists "write guard: update" on public.monthly_plans;
create policy "write guard: update" on public.monthly_plans as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.monthly_plans;
create policy "write guard: delete" on public.monthly_plans as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.risks;
create policy "write guard: insert" on public.risks as restrictive for insert to authenticated with check ((select public.app_staff()));

drop policy if exists "write guard: update" on public.risks;
create policy "write guard: update" on public.risks as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.risks;
create policy "write guard: delete" on public.risks as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.deliverables;
create policy "write guard: insert" on public.deliverables as restrictive for insert to authenticated with check ((select public.app_staff()));

drop policy if exists "write guard: update" on public.deliverables;
create policy "write guard: update" on public.deliverables as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.deliverables;
create policy "write guard: delete" on public.deliverables as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.change_requests;
create policy "write guard: insert" on public.change_requests as restrictive for insert to authenticated with check ((select public.app_staff()));

drop policy if exists "write guard: update" on public.change_requests;
create policy "write guard: update" on public.change_requests as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.change_requests;
create policy "write guard: delete" on public.change_requests as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.calendar_events;
create policy "write guard: insert" on public.calendar_events as restrictive for insert to authenticated with check ((select public.app_staff()));

drop policy if exists "write guard: update" on public.calendar_events;
create policy "write guard: update" on public.calendar_events as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.calendar_events;
create policy "write guard: delete" on public.calendar_events as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.library_docs;
create policy "write guard: insert" on public.library_docs as restrictive for insert to authenticated with check ((select public.app_staff()));

drop policy if exists "write guard: update" on public.library_docs;
create policy "write guard: update" on public.library_docs as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.library_docs;
create policy "write guard: delete" on public.library_docs as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.team;
create policy "write guard: insert" on public.team as restrictive for insert to authenticated with check ((select public.app_staff()));

drop policy if exists "write guard: update" on public.team;
create policy "write guard: update" on public.team as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.team;
create policy "write guard: delete" on public.team as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.app_settings;
create policy "write guard: insert" on public.app_settings as restrictive for insert to authenticated with check ((select public.app_staff()));

drop policy if exists "write guard: update" on public.app_settings;
create policy "write guard: update" on public.app_settings as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.app_settings;
create policy "write guard: delete" on public.app_settings as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.channel_messages;
create policy "write guard: insert" on public.channel_messages as restrictive for insert to authenticated with check ((select public.app_staff()));

drop policy if exists "write guard: update" on public.channel_messages;
create policy "write guard: update" on public.channel_messages as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.channel_messages;
create policy "write guard: delete" on public.channel_messages as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.channel_seen;
create policy "write guard: insert" on public.channel_seen as restrictive for insert to authenticated with check ((select public.app_staff()));

drop policy if exists "write guard: update" on public.channel_seen;
create policy "write guard: update" on public.channel_seen as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.channel_seen;
create policy "write guard: delete" on public.channel_seen as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.phase_trees;
create policy "write guard: insert" on public.phase_trees as restrictive for insert to authenticated with check ((select public.app_staff()) or ((select public.app_active()) and project_id = (select public.app_me()->>'project')));

drop policy if exists "write guard: update" on public.phase_trees;
create policy "write guard: update" on public.phase_trees as restrictive for update to authenticated using ((select public.app_staff()) or ((select public.app_active()) and project_id = (select public.app_me()->>'project'))) with check ((select public.app_staff()) or ((select public.app_active()) and project_id = (select public.app_me()->>'project')));

drop policy if exists "write guard: delete" on public.phase_trees;
create policy "write guard: delete" on public.phase_trees as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.issues;
create policy "write guard: insert" on public.issues as restrictive for insert to authenticated with check ((select public.app_staff()) or ((select public.app_active()) and project in (select public.app_visible_project_names())));

drop policy if exists "write guard: update" on public.issues;
create policy "write guard: update" on public.issues as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.issues;
create policy "write guard: delete" on public.issues as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.notifications;
create policy "write guard: insert" on public.notifications as restrictive for insert to authenticated with check ((select public.app_active()));

drop policy if exists "write guard: update" on public.notifications;
create policy "write guard: update" on public.notifications as restrictive for update to authenticated using ((select public.app_staff())) with check ((select public.app_staff()));

drop policy if exists "write guard: delete" on public.notifications;
create policy "write guard: delete" on public.notifications as restrictive for delete to authenticated using ((select public.app_staff()));

drop policy if exists "write guard: insert" on public.activity_logs;
create policy "write guard: insert" on public.activity_logs as restrictive for insert to authenticated with check ((select public.app_active()) and lower(user_email) = lower((select auth.jwt()->>'email')));

drop policy if exists "write guard: update" on public.activity_logs;
create policy "write guard: update" on public.activity_logs as restrictive for update to authenticated using (false) with check (false);

drop policy if exists "write guard: delete" on public.activity_logs;
create policy "write guard: delete" on public.activity_logs as restrictive for delete to authenticated using (false);

drop policy if exists "write guard: insert" on public.login_logs;
create policy "write guard: insert" on public.login_logs as restrictive for insert to authenticated with check ((select public.app_active()) and lower(user_email) = lower((select auth.jwt()->>'email')));

drop policy if exists "write guard: update" on public.login_logs;
create policy "write guard: update" on public.login_logs as restrictive for update to authenticated using (false) with check (false);

drop policy if exists "write guard: delete" on public.login_logs;
create policy "write guard: delete" on public.login_logs as restrictive for delete to authenticated using (false);

drop policy if exists "write guard: insert" on public.id_counters;
create policy "write guard: insert" on public.id_counters as restrictive for insert to authenticated with check (false);

drop policy if exists "write guard: update" on public.id_counters;
create policy "write guard: update" on public.id_counters as restrictive for update to authenticated using (false) with check (false);

drop policy if exists "write guard: delete" on public.id_counters;
create policy "write guard: delete" on public.id_counters as restrictive for delete to authenticated using (false);
