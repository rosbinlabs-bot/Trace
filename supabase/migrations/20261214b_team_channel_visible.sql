-- Ping "Team" channel: messages carry projectId '__team__' (project 'Team'), which is not a real project,
-- so the project-scoped read rule hid them from everyone except admins. Staff (not clients) can read them.
drop policy if exists "scope: project rows" on public.channel_messages;
create policy "scope: project rows" on public.channel_messages as restrictive for select to authenticated
  using ((select public.app_bootstrap()) or (select public.app_is_admin())
         or (not (select public.app_is_client()) and (
               payload->>'projectId' in (select public.app_visible_project_ids())
            or payload->>'project'   in (select public.app_visible_project_names())
            or ((select public.app_me()) is not null and payload->>'projectId' = '__team__'))));
