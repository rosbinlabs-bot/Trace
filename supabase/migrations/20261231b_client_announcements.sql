-- A client's announcements: only the live ones addressed to clients or to everyone, without the author.
-- Apply before the app change that calls it.
create or replace function public.client_flash_messages() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(m - 'createdBy' order by m->>'createdAt'), '[]'::jsonb)
  from public.admin_data a cross join lateral jsonb_array_elements(a.value) m
  where public.app_is_client() and a.key = 'flashMessages' and jsonb_typeof(a.value) = 'array'
    and a.tenant_id::text = public.current_tenant_id()::text
    and coalesce(m->>'active', 'true') <> 'false' and m->>'audience' in ('clients', 'all')
$$;
revoke all on function public.client_flash_messages() from public, anon;
grant execute on function public.client_flash_messages() to authenticated;
