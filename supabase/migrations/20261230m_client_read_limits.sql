-- What a client login can read (applied to the live database on 2026-12-30). Their screens stay as they are; the data behind them is cut down to what they use.
-- Logs: own entries only. Invoices and Ping "seen" marks: none. Settings: only the few the portal needs.
-- Notifications: only what their bell shows. Logins that are not Active also lose the logs, invoices and marks.
-- Undo: drop the "client limit: ..." policies.

do $do$
declare t text;
begin
  foreach t in array array['activity_logs','login_logs'] loop
    execute format('drop policy if exists "client limit: read" on public.%I', t);
    execute format($p$create policy "client limit: read" on public.%I as restrictive for select to authenticated
      using ((select public.app_staff()) or lower(user_email) = lower((select auth.jwt()->>'email')))$p$, t);
  end loop;
  foreach t in array array['invoices','channel_seen'] loop
    execute format('drop policy if exists "client limit: read" on public.%I', t);
    execute format('create policy "client limit: read" on public.%I as restrictive for select to authenticated using ((select public.app_staff()))', t);
  end loop;
end $do$;

drop policy if exists "client limit: read" on public.admin_data;
create policy "client limit: read" on public.admin_data as restrictive for select to authenticated
  using (not (select public.app_is_client())
    or key in ('company', 'matrix', 'designationLevel', 'designationHierarchyLevel', 'designations', 'notifications', 'flashMessages', 'approvalEscalation')
    or key like 'cf:%');   -- feedback rows are already limited to the client's own project

drop policy if exists "client limit: read" on public.notifications;
create policy "client limit: read" on public.notifications as restrictive for select to authenticated
  using (not (select public.app_is_client())
    or (coalesce(payload->>'type', '') not like 'Project Termina%'
        and (coalesce(jsonb_typeof(payload->'forEmails'), 'null') <> 'array'
             or exists (select 1 from jsonb_array_elements_text(payload->'forEmails') e where lower(e) = lower(auth.jwt()->>'email')))));
