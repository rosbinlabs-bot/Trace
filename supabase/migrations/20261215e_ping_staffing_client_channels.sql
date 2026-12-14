-- Ping: one channel per Staffing client under Team Staffing (2026-12-15). Run ONCE in the Supabase SQL editor, after 20261215d. Safe to run again.
-- Those channels use the id 'sc:' + the client id (not a real project), so staff must be allowed to read them like the other common channels.
-- Who sees which client channel is decided in the app (Team Staffing members, limited to the clients they are assigned to).
drop policy if exists "scope: project rows" on public.channel_messages;
create policy "scope: project rows" on public.channel_messages as restrictive for select to authenticated
  using ((select public.app_bootstrap()) or (select public.app_is_admin())
         or (not (select public.app_is_client()) and (
               payload->>'projectId' in (select public.app_visible_project_ids())
            or payload->>'project'   in (select public.app_visible_project_names())
            or ((select public.app_me()) is not null and (payload->>'projectId' in ('__team__', '__staffing__', '__bd__') or payload->>'projectId' like 'sc:%')))));
