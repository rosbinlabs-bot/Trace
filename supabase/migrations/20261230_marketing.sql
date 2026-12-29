-- Marketing section (2026-12-30). Run ONCE in the Supabase SQL editor, after 20261229_client_portal.sql. Safe to run again.
-- Figures, leads and WhatsApp messages are written only by the server functions (service role). People read what their
-- Marketing permission and brand list allow; they write only the content calendar and the account choices.

-- 0 none, 1 view, 2 edit, 3 full. Mirrors mktRight() in src/shared.tsx. Super Admin always 3; closed without a department mapping.
create or replace function public.app_mkt_rank(sect text) returns int
language plpgsql stable security definer set search_path = public as $$
declare u jsonb; em text; des text; lvl text; dm jsonb; cfg jsonb; ov jsonb; t text := public.current_tenant_id()::text;
begin
  if public.app_is_super_admin() then return 3; end if;
  u := public.app_me();
  if u is null or coalesce(u->>'type','') = 'Client' then return 0; end if;
  select value into dm from public.admin_data where key = 'deptMap' and tenant_id::text = t limit 1;
  if dm is null or coalesce((dm->>'enabled')::boolean, true) is false then return 0; end if;
  em := lower(coalesce(u->>'email','')); des := lower(trim(coalesce(u->>'designation','')));
  if exists (select 1 from jsonb_array_elements(coalesce(dm->'excluded','[]'::jsonb)) e where e->>'deptId' = 'marketing' and lower(e->>'email') = em) then return 0; end if;
  if not ( exists (select 1 from jsonb_array_elements(coalesce(dm->'members','[]'::jsonb)) m where m->>'deptId' = 'marketing' and lower(m->>'email') = em)
        or exists (select 1 from jsonb_object_keys(coalesce(dm->'designations'->'marketing','{}'::jsonb)) k where lower(trim(k)) = des and des <> '')
        or lower(coalesce(u->>'dept','')) like '%marketing%' ) then return 0; end if;
  select value into cfg from public.admin_data where key = 'mktAccess' and tenant_id::text = t limit 1;
  select o into ov from jsonb_array_elements(coalesce(dm->'overrides','[]'::jsonb)) o where o->>'deptId' = 'marketing' and lower(o->>'email') = em limit 1;
  if ov is not null then
    return case lower(coalesce(ov->'rights'->>sect,'')) when 'full' then 3 when 'edit' then 2 when 'view' then 1 else 0 end;
  end if;
  lvl := coalesce(
    (select nullif(m->>'level','') from jsonb_array_elements(coalesce(dm->'members','[]'::jsonb)) m where m->>'deptId' = 'marketing' and lower(m->>'email') = em limit 1),
    (select nullif(d.value,'') from jsonb_each_text(coalesce(dm->'designations'->'marketing','{}'::jsonb)) d where lower(trim(d.key)) = des limit 1),
    public.app_my_level());
  if jsonb_typeof(cfg->'rules') is distinct from 'array' then
    if lvl in ('L1','L2') then return 3; end if;
    return case sect when 'calendar' then 2 when 'inbox' then 2 when 'ads' then 0 else 1 end;
  end if;
  return coalesce((select max(case lower(coalesce(r->'rights'->>sect,'')) when 'full' then 3 when 'edit' then 2 when 'view' then 1 else 0 end)
    from jsonb_array_elements(cfg->'rules') r
    where (r->>'kind' = 'designation' and lower(trim(r->>'name')) = des) or (r->>'kind' = 'level' and r->>'name' = lvl)), 0);
end $$;

create or replace function public.app_mkt_brand(b text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_is_super_admin() or exists (
    select 1 from public.admin_data a
    where a.key = 'mktAccess' and a.tenant_id::text = public.current_tenant_id()::text
      and coalesce(a.value->'brands'->lower(coalesce(public.app_me()->>'email','')), '[]'::jsonb) ? b);
$$;
revoke execute on function public.app_mkt_rank(text), public.app_mkt_brand(text) from public, anon;
grant execute on function public.app_mkt_rank(text), public.app_mkt_brand(text) to authenticated;

-- ---- tables ----
create table if not exists public.mkt_accounts (
  tenant_id text not null, brand text not null, page_id text, page_name text, ig_id text, ig_name text,
  ad_account_id text, ad_account_name text, currency text, wa_phone_id text, wa_number text, updated_at timestamptz not null default now(),
  primary key (tenant_id, brand));
create table if not exists public.mkt_daily (
  tenant_id text not null, brand text not null, channel text not null, date date not null,
  followers int, reach int, engagement int, primary key (tenant_id, brand, channel, date));
create table if not exists public.mkt_posts (
  tenant_id text not null, brand text not null, channel text not null, id text not null, date date not null,
  title text, reach int not null default 0, engagement int not null default 0, primary key (tenant_id, id));
create table if not exists public.mkt_ads (
  tenant_id text not null, brand text not null, campaign_id text not null, campaign text, date date not null,
  spend numeric not null default 0, impressions int not null default 0, reach int not null default 0, clicks int not null default 0, leads int not null default 0,
  primary key (tenant_id, brand, campaign_id, date));
create table if not exists public.mkt_schedule (
  id uuid primary key default gen_random_uuid(), tenant_id text not null, brand text not null, channels text[] not null,
  caption text not null default '', media_url text, publish_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft','pending','approved','publishing','published','failed')),
  created_by text, approved_by text, results jsonb not null default '{}'::jsonb, error text, claimed_at timestamptz, created_at timestamptz not null default now());
create table if not exists public.mkt_leads (
  id uuid primary key default gen_random_uuid(), tenant_id text not null, brand text not null, source text not null, external_id text not null,
  name text, phone text, email text, details jsonb not null default '{}'::jsonb, received_at timestamptz not null default now(), crm_lead_id text,
  unique (tenant_id, source, external_id));
create table if not exists public.mkt_messages (
  tenant_id text not null, id text not null, brand text not null, contact text not null, contact_name text,
  direction text not null check (direction in ('in','out')), body text, status text, at timestamptz not null default now(), sent_by text,
  primary key (tenant_id, id));
create table if not exists public.mkt_sync_log (
  tenant_id text not null, brand text not null, ran_at timestamptz not null default now(), ok boolean not null, note text,
  primary key (tenant_id, brand));

-- ---- row security ----
do $$ declare x record; begin
  for x in select * from (values ('mkt_accounts','dashboard'), ('mkt_daily','dashboard'), ('mkt_posts','dashboard'), ('mkt_sync_log','dashboard'),
                                 ('mkt_ads','ads'), ('mkt_schedule','calendar'), ('mkt_leads','leads'), ('mkt_messages','inbox')) v(tbl, sect) loop
    execute format('alter table public.%I enable row level security', x.tbl);
    execute format('revoke all on public.%I from anon', x.tbl);
    execute format('grant select, insert, update, delete on public.%I to authenticated', x.tbl);
    execute format('grant all on public.%I to service_role', x.tbl);
    execute format('drop policy if exists "mkt read" on public.%I', x.tbl);
    execute format('create policy "mkt read" on public.%I for select to authenticated using (tenant_id = public.current_tenant_id()::text and public.app_mkt_brand(brand) and public.app_mkt_rank(%L) >= 1)', x.tbl, x.sect);
  end loop;
end $$;

drop policy if exists "mkt accounts add" on public.mkt_accounts;
create policy "mkt accounts add" on public.mkt_accounts for insert to authenticated
  with check (tenant_id = public.current_tenant_id()::text and public.app_mkt_brand(brand) and public.app_mkt_rank('dashboard') >= 3);
drop policy if exists "mkt accounts change" on public.mkt_accounts;
create policy "mkt accounts change" on public.mkt_accounts for update to authenticated
  using (tenant_id = public.current_tenant_id()::text and public.app_mkt_brand(brand) and public.app_mkt_rank('dashboard') >= 3)
  with check (tenant_id = public.current_tenant_id()::text and public.app_mkt_brand(brand) and public.app_mkt_rank('dashboard') >= 3);

drop policy if exists "mkt schedule add" on public.mkt_schedule;
create policy "mkt schedule add" on public.mkt_schedule for insert to authenticated
  with check (tenant_id = public.current_tenant_id()::text and public.app_mkt_brand(brand) and public.app_mkt_rank('calendar') >= 2);
drop policy if exists "mkt schedule change" on public.mkt_schedule;
create policy "mkt schedule change" on public.mkt_schedule for update to authenticated
  using (tenant_id = public.current_tenant_id()::text and public.app_mkt_brand(brand) and public.app_mkt_rank('calendar') >= 2)
  with check (tenant_id = public.current_tenant_id()::text and public.app_mkt_brand(brand) and public.app_mkt_rank('calendar') >= 2);
drop policy if exists "mkt schedule remove" on public.mkt_schedule;
create policy "mkt schedule remove" on public.mkt_schedule for delete to authenticated
  using (tenant_id = public.current_tenant_id()::text and public.app_mkt_brand(brand) and public.app_mkt_rank('calendar') >= 2 and status not in ('publishing','published'));

-- Approval: only Full may approve, or touch an approved or failed post. Publishing states belong to the server.
create or replace function public.mkt_schedule_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare me text := lower(coalesce(auth.jwt()->>'email','')); full_ boolean;
begin
  if coalesce(auth.jwt()->>'role','') = 'service_role' then return new; end if;
  full_ := public.app_mkt_rank('calendar') >= 3;
  if new.status in ('publishing','published','failed') then raise exception 'Only the server can set that status.'; end if;
  if tg_op = 'UPDATE' then
    if old.status in ('publishing','published') then raise exception 'A post that is publishing or published cannot be changed.'; end if;
    if old.status in ('approved','failed') and not full_ then raise exception 'Only an approver can change an approved post.'; end if;
    new.created_by := old.created_by; new.results := old.results;
  else
    new.created_by := me; new.results := '{}'::jsonb;
  end if;
  if new.status = 'approved' then
    if not full_ then raise exception 'Only an approver can approve a post.'; end if;
    new.approved_by := me; new.error := null;
  else new.approved_by := null; end if;
  return new;
end $$;
drop trigger if exists mkt_schedule_guard on public.mkt_schedule;
create trigger mkt_schedule_guard before insert or update on public.mkt_schedule for each row execute function public.mkt_schedule_guard();

-- Puts a new marketing lead into CRM (admin_data 'crm:leads'). A lead with the same phone number is linked, not duplicated.
create or replace function public.mkt_push_lead(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare l public.mkt_leads; arr jsonb; digits text; found_ text; new_id text;
begin
  select * into l from public.mkt_leads where id = p_id for update;
  if l.id is null or l.crm_lead_id is not null then return l.crm_lead_id; end if;
  insert into public.admin_data (tenant_id, key, value)
    select a.tenant_id, 'crm:leads', '[]'::jsonb from public.admin_data a where a.tenant_id::text = l.tenant_id and a.key = 'users'
    and not exists (select 1 from public.admin_data c where c.tenant_id::text = l.tenant_id and c.key = 'crm:leads');
  select value into arr from public.admin_data where tenant_id::text = l.tenant_id and key = 'crm:leads' for update;
  digits := right(regexp_replace(coalesce(l.phone,''), '[^0-9]', '', 'g'), 10);
  if length(digits) >= 8 then
    select e->>'id' into found_ from jsonb_array_elements(arr) e where right(regexp_replace(coalesce(e->>'phone',''), '[^0-9]', '', 'g'), 10) = digits limit 1;
  end if;
  if found_ is null then
    new_id := 'LD-M-' || substr(replace(l.id::text,'-',''), 1, 10);
    update public.admin_data set value = arr || jsonb_build_array(jsonb_build_object(
      'id', new_id, 'createdAt', to_char(l.received_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'),
      'name', coalesce(nullif(l.details->>'company',''), nullif(l.name,''), l.phone, 'Marketing enquiry'), 'contactName', coalesce(l.name,''),
      'phone', coalesce(l.phone,''), 'email', coalesce(l.email,''), 'stage', 'New', 'owner', '',
      'source', case l.source when 'whatsapp' then 'WhatsApp' else 'Meta ad' end,
      'notes', 'From ' || upper(l.brand) || ' marketing (' || case l.source when 'whatsapp' then 'WhatsApp message' else 'ad form' end || ')'))
      where tenant_id::text = l.tenant_id and key = 'crm:leads';
  end if;
  update public.mkt_leads set crm_lead_id = coalesce(found_, new_id) where id = p_id;
  return coalesce(found_, new_id);
end $$;
revoke execute on function public.mkt_push_lead(uuid) from public, anon, authenticated;
grant execute on function public.mkt_push_lead(uuid) to service_role;

-- Pictures for posts. Public read because Meta fetches the picture from its address when publishing.
insert into storage.buckets (id, name, public) values ('mkt-media', 'mkt-media', true) on conflict (id) do nothing;
drop policy if exists "mkt media upload" on storage.objects;
create policy "mkt media upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'mkt-media' and public.app_mkt_rank('calendar') >= 2);
