-- Clients can no longer read the projects table itself; they get their project from client_projects().
-- Apply only after the app change is live. Undo: drop policy "client limit: read" on public.projects.
drop policy if exists "client limit: read" on public.projects;
create policy "client limit: read" on public.projects as restrictive for select to authenticated
  using (not (select public.app_is_client()));

-- Billing reminders are for your own staff: take them out of what a client can read.
drop policy if exists "client limit: read" on public.notifications;
create policy "client limit: read" on public.notifications as restrictive for select to authenticated
  using (not (select public.app_is_client())
    or (coalesce(payload->>'type', '') not like 'Project Termina%'
        and coalesce(payload->>'type', '') <> 'Billing Due Soon'
        and (coalesce(jsonb_typeof(payload->'forEmails'), 'null') <> 'array'
             or exists (select 1 from jsonb_array_elements_text(payload->'forEmails') e where lower(e) = lower(auth.jwt()->>'email')))));
