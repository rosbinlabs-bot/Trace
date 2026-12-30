-- Fix 4, step 1: CRM leads get their own table, one row per lead.
-- Additive: the old list (admin_data 'crm:leads') stays, and every change made to it is copied into the table,
-- so browser tabs still running the old app (and Marketing lead push) keep working during the switch.

create table public.crm_leads (
  tenant_id text not null references public.tenants(id) on delete cascade,
  id text not null,
  data jsonb not null,
  seq bigint generated always as identity,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, id)
);
create index crm_leads_order on public.crm_leads (tenant_id, seq);
alter table public.crm_leads enable row level security;
revoke all on public.crm_leads from anon, authenticated;
grant select, insert, update, delete on public.crm_leads to authenticated, service_role;

create policy "crm leads: read" on public.crm_leads for select to authenticated
  using (tenant_id = (select public.current_tenant_id()) and (select public.app_crm_rank_base('leads')) >= 1);
create policy "crm leads: add" on public.crm_leads for insert to authenticated
  with check (tenant_id = (select public.current_tenant_id()) and (select public.app_active()) and (select public.app_crm_rank_base('leads')) >= 2);
create policy "crm leads: change" on public.crm_leads for update to authenticated
  using (tenant_id = (select public.current_tenant_id()) and (select public.app_active()) and (select public.app_crm_rank_base('leads')) >= 2)
  with check (tenant_id = (select public.current_tenant_id()) and (select public.app_active()) and (select public.app_crm_rank_base('leads')) >= 2);
-- Same as the Delete button: Super Admin, or L1 / L2 with Full rights on Leads.
create policy "crm leads: delete" on public.crm_leads for delete to authenticated
  using (tenant_id = (select public.current_tenant_id()) and (select public.app_active())
    and ((select public.app_is_super_admin())
      or ((select public.app_crm_rank_base('leads')) >= 3 and (select public.app_my_level()) in ('L1','L2'))));

create or replace function public.crm_leads_mirror() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare o jsonb := '[]'; n jsonb := '[]';
begin
  if jsonb_typeof(new.value) = 'array' then n := new.value; end if;
  if tg_op = 'UPDATE' and jsonb_typeof(old.value) = 'array' then o := old.value; end if;
  -- only what this save changed, so an old tab cannot overwrite leads it did not touch
  insert into public.crm_leads (tenant_id, id, data)
    select new.tenant_id, e->>'id', e from jsonb_array_elements(n) with ordinality x(e, i)
    where coalesce(e->>'id','') <> '' and not exists (select 1 from jsonb_array_elements(o) p where p = e)
    order by i
  on conflict (tenant_id, id) do update set data = excluded.data, updated_at = now();
  delete from public.crm_leads c where c.tenant_id = new.tenant_id
    and c.id in (select p->>'id' from jsonb_array_elements(o) p)
    and c.id not in (select coalesce(e->>'id','') from jsonb_array_elements(n) e);
  return null;
end $$;
revoke all on function public.crm_leads_mirror() from public, anon, authenticated;

create trigger crm_leads_mirror after insert or update on public.admin_data
  for each row when (new.key = 'crm:leads') execute function public.crm_leads_mirror();

-- copy what is there now
insert into public.crm_leads (tenant_id, id, data)
  select a.tenant_id, e->>'id', e
  from public.admin_data a, jsonb_array_elements(case when jsonb_typeof(a.value) = 'array' then a.value else '[]'::jsonb end) with ordinality x(e, i)
  where a.key = 'crm:leads' and coalesce(e->>'id','') <> ''
  order by a.tenant_id, i
on conflict (tenant_id, id) do nothing;

alter publication supabase_realtime add table public.crm_leads;
