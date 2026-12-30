-- Fix 4, step 5: staffing lists get their own table, one row per record ('list' is the old admin_data key).
-- Additive: the old admin_data lists stay, and every change made to them is copied into the table,
-- so browser tabs still running the old app keep working during the switch. staff:config stays where it is.
create table public.staff_rows (
  tenant_id text not null references public.tenants(id) on delete cascade,
  list text not null check (list in ('staff:clients','staff:onboarding','staff:openings','staff:moves','staff:visits',
    'staff:visitplans','staff:payrolls','staff:invoices','staff:receipts','staff:reports','staff:worklog')),
  id text not null,
  data jsonb not null,
  seq bigint generated always as identity,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, list, id));
create index staff_rows_order on public.staff_rows (tenant_id, seq);
alter table public.staff_rows enable row level security;
revoke all on public.staff_rows from anon, authenticated;
grant select, insert, update, delete on public.staff_rows to authenticated, service_role;

-- The lists the signed-in person holds at least this rank on; worked out once per query, not once per row.
create function public.app_staff_lists(min_rank int) returns text[]
language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(l), '{}') from unnest(array['staff:clients','staff:onboarding','staff:openings','staff:moves','staff:visits',
    'staff:visitplans','staff:payrolls','staff:invoices','staff:receipts','staff:reports','staff:worklog']) l
  where public.app_staff_rank_base(public.staff_section(l)) >= min_rank
$$;
revoke all on function public.app_staff_lists(int) from public, anon;
grant execute on function public.app_staff_lists(int) to authenticated, service_role;

-- Same rights as the old lists: view reads; edit adds, changes and removes entries.
create policy "staff rows: read" on public.staff_rows for select to authenticated
  using (tenant_id = (select public.current_tenant_id()) and list = any ((select public.app_staff_lists(1))::text[]));
create policy "staff rows: add" on public.staff_rows for insert to authenticated
  with check (tenant_id = (select public.current_tenant_id()) and (select public.app_active()) and list = any ((select public.app_staff_lists(2))::text[]));
create policy "staff rows: change" on public.staff_rows for update to authenticated
  using (tenant_id = (select public.current_tenant_id()) and (select public.app_active()) and list = any ((select public.app_staff_lists(2))::text[]))
  with check (tenant_id = (select public.current_tenant_id()) and (select public.app_active()) and list = any ((select public.app_staff_lists(2))::text[]));
create policy "staff rows: delete" on public.staff_rows for delete to authenticated
  using (tenant_id = (select public.current_tenant_id()) and (select public.app_active()) and list = any ((select public.app_staff_lists(2))::text[]));
alter publication supabase_realtime add table public.staff_rows;

create function public.staff_list_mirror() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare o jsonb := '[]'; n jsonb := '[]';
begin
  if jsonb_typeof(new.value) = 'array' then n := new.value; end if;
  if tg_op = 'UPDATE' and jsonb_typeof(old.value) = 'array' then o := old.value; end if;
  -- only what this save changed, so an old tab cannot overwrite records it did not touch
  insert into public.staff_rows (tenant_id, list, id, data)
    select new.tenant_id, new.key, e->>'id', e from jsonb_array_elements(n) with ordinality x(e, i)
    where coalesce(e->>'id','') <> '' and not exists (select 1 from jsonb_array_elements(o) p where p = e)
    order by i
    on conflict (tenant_id, list, id) do update set data = excluded.data, updated_at = now();
  delete from public.staff_rows s where s.tenant_id = new.tenant_id and s.list = new.key
    and s.id in (select p->>'id' from jsonb_array_elements(o) p)
    and s.id not in (select coalesce(e->>'id','') from jsonb_array_elements(n) e);
  return null;
end $$;
revoke all on function public.staff_list_mirror() from public, anon, authenticated;
create trigger staff_list_mirror after insert or update on public.admin_data
  for each row when (new.key like 'staff:%' and new.key <> 'staff:config')
  execute function public.staff_list_mirror();

-- copy what is there now
insert into public.staff_rows (tenant_id, list, id, data)
  select a.tenant_id, a.key, e->>'id', e
  from public.admin_data a, jsonb_array_elements(case when jsonb_typeof(a.value) = 'array' then a.value else '[]'::jsonb end) with ordinality x(e, i)
  where a.key like 'staff:%' and a.key <> 'staff:config' and coalesce(e->>'id','') <> ''
  order by a.tenant_id, a.key, i
  on conflict (tenant_id, list, id) do nothing;

-- The Client Portal, ticket actions and the agreement-file rule all read staffing lists through this one function.
create or replace function public.app_staff_rows(k text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(data order by seq), '[]'::jsonb) from public.staff_rows
  where list = k and tenant_id = public.current_tenant_id()::text
$$;
