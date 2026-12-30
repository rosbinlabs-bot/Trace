-- Fix 4, step 3: the other CRM lists get their own tables, one row per record (same method as crm_leads).
-- Additive: the old admin_data lists stay, and every change made to them is copied into the tables,
-- so browser tabs still running the old app keep working during the switch.
do $do$
declare
  r record; rank text; base text; del text;
begin
  for r in select * from (values ('crm_opps','opps'), ('crm_contacts','contacts'), ('crm_clients','clients'),
                                 ('crm_proposals','proposals'), ('crm_mous','mous'), ('crm_events','calendar')) v(t, sect)
  loop
    execute format('create table public.%I (
      tenant_id text not null references public.tenants(id) on delete cascade,
      id text not null,
      data jsonb not null,
      seq bigint generated always as identity,
      updated_at timestamptz not null default now(),
      primary key (tenant_id, id))', r.t);
    execute format('create index %I on public.%I (tenant_id, seq)', r.t || '_order', r.t);
    execute format('alter table public.%I enable row level security', r.t);
    execute format('revoke all on public.%I from anon, authenticated', r.t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', r.t);

    rank := format('(select public.app_crm_rank_base(%L))', r.sect);
    base := 'tenant_id = (select public.current_tenant_id()) and (select public.app_active())';
    -- Delete as the screens allow it: Full rights; a calendar event also by its owner who can edit.
    del := rank || ' >= 3';
    if r.t = 'crm_events' then
      del := '(' || del || ' or (' || rank || ' >= 2 and lower(coalesce(data->>''owner'','''')) = lower(coalesce((select auth.jwt()->>''email''),''''))))';
    end if;

    execute format('create policy "crm rows: read" on public.%I for select to authenticated using (tenant_id = (select public.current_tenant_id()) and %s >= 1)', r.t, rank);
    execute format('create policy "crm rows: add" on public.%I for insert to authenticated with check (%s and %s >= 2)', r.t, base, rank);
    execute format('create policy "crm rows: change" on public.%I for update to authenticated using (%s and %s >= 2) with check (%s and %s >= 2)', r.t, base, rank, base, rank);
    execute format('create policy "crm rows: delete" on public.%I for delete to authenticated using (%s and %s)', r.t, base, del);

    execute format('alter publication supabase_realtime add table public.%I', r.t);
  end loop;
end $do$;

create or replace function public.crm_list_mirror() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare t text := replace(new.key, 'crm:', 'crm_'); o jsonb := '[]'; n jsonb := '[]';
begin
  if jsonb_typeof(new.value) = 'array' then n := new.value; end if;
  if tg_op = 'UPDATE' and jsonb_typeof(old.value) = 'array' then o := old.value; end if;
  -- only what this save changed, so an old tab cannot overwrite records it did not touch
  execute format('insert into public.%I (tenant_id, id, data)
    select $1, e->>''id'', e from jsonb_array_elements($2) with ordinality x(e, i)
    where coalesce(e->>''id'','''') <> '''' and not exists (select 1 from jsonb_array_elements($3) p where p = e)
    order by i
    on conflict (tenant_id, id) do update set data = excluded.data, updated_at = now()', t) using new.tenant_id, n, o;
  execute format('delete from public.%I c where c.tenant_id = $1
    and c.id in (select p->>''id'' from jsonb_array_elements($3) p)
    and c.id not in (select coalesce(e->>''id'','''') from jsonb_array_elements($2) e)', t) using new.tenant_id, n, o;
  return null;
end $$;
revoke all on function public.crm_list_mirror() from public, anon, authenticated;

create trigger crm_list_mirror after insert or update on public.admin_data
  for each row when (new.key in ('crm:opps','crm:contacts','crm:clients','crm:proposals','crm:mous','crm:events'))
  execute function public.crm_list_mirror();

-- copy what is there now
do $do$
declare t text;
begin
  foreach t in array array['crm_opps','crm_contacts','crm_clients','crm_proposals','crm_mous','crm_events'] loop
    execute format('insert into public.%I (tenant_id, id, data)
      select a.tenant_id, e->>''id'', e
      from public.admin_data a, jsonb_array_elements(case when jsonb_typeof(a.value) = ''array'' then a.value else ''[]''::jsonb end) with ordinality x(e, i)
      where a.key = %L and coalesce(e->>''id'','''') <> ''''
      order by a.tenant_id, i
      on conflict (tenant_id, id) do nothing', t, replace(t, 'crm_', 'crm:'));
  end loop;
end $do$;
