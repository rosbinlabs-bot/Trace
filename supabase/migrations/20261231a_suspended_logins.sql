-- A login that is not Active (suspended, pending approval, removed) reads nothing but its own user record,
-- which is what the "account deactivated" screen needs. Database only; no app change.
create or replace function public.client_visible_users() returns jsonb language sql stable security definer set search_path to 'public' as $$
  with a as (select value v from public.admin_data
             where key='users' and tenant_id::text = public.current_tenant_id()::text limit 1),
  pr as (select p.* from public.projects p
         where p.tenant_id::text = public.current_tenant_id()::text
           and p.id::text = public.app_me()->>'project')
  select coalesce((select jsonb_agg(u - 'password') from a cross join lateral jsonb_array_elements(a.v) u
      where lower(u->>'email') = lower(auth.jwt()->>'email')
         or (public.app_me() is not null and (
              (u->>'name') in (select t->>'name' from pr cross join lateral jsonb_array_elements(coalesce(to_jsonb(pr.team),'[]'::jsonb)) t)
              or (coalesce(u->>'type','')='Client' and u->>'project' = public.app_me()->>'project')))), '[]'::jsonb);
$$;

drop policy if exists "active only: read" on public.admin_data;
create policy "active only: read" on public.admin_data as restrictive for select to authenticated using ((select public.app_active()));
drop policy if exists "active only: read" on public.app_settings;
create policy "active only: read" on public.app_settings as restrictive for select to authenticated using ((select public.app_active()));
drop policy if exists "active only: read" on public.id_counters;
create policy "active only: read" on public.id_counters as restrictive for select to authenticated using ((select public.app_active()));
-- Storage is shared with other apps in this database, so only Trace's own buckets are named.
drop policy if exists "active only: files" on storage.objects;
create policy "active only: files" on storage.objects as restrictive for select to public
  using (bucket_id not in ('library-docs','phase-docs','risk-docs','chat-files') or (select public.app_active()));
