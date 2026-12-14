-- Ping: Team Staffing and Team BD channels (2026-12-15). Run ONCE in the Supabase SQL editor, after 20261215c. Safe to run again.
-- These two channels use the ids '__staffing__' and '__bd__' (like the Team channel's '__team__'), which are not real projects,
-- so staff need to be allowed to read them. Who belongs to each channel is decided in the app from the person's designation.
drop policy if exists "scope: project rows" on public.channel_messages;
create policy "scope: project rows" on public.channel_messages as restrictive for select to authenticated
  using ((select public.app_bootstrap()) or (select public.app_is_admin())
         or (not (select public.app_is_client()) and (
               payload->>'projectId' in (select public.app_visible_project_ids())
            or payload->>'project'   in (select public.app_visible_project_names())
            or ((select public.app_me()) is not null and payload->>'projectId' in ('__team__', '__staffing__', '__bd__')))));
