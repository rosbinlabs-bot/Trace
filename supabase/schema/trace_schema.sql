-- Trace PMT database structure, read from the live project on 2026-12-30.
-- Structure only: no data, no secrets. Objects of other apps sharing the database are left out.
set check_function_bodies = off;

-- ===== Extensions =====

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_stat_statements with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists supabase_vault with schema vault;
create extension if not exists "uuid-ossp" with schema extensions;

-- ===== Tables =====

create table if not exists public.activity_logs (
  id text not null,
  tenant_id text not null,
  user_email text not null,
  user_name text,
  module text not null,
  action text not null,
  project text,
  at timestamp with time zone default now() not null
);
create table if not exists public.admin_data (
  key text not null,
  value jsonb default '{}'::jsonb not null,
  updated_at timestamp with time zone default now(),
  tenant_id text not null
);
create table if not exists public.app_settings (
  data jsonb default '{}'::jsonb not null,
  updated_at timestamp with time zone default now(),
  tenant_id text not null
);
create table if not exists public.calendar_events (
  id text not null,
  event_date date,
  type text,
  title text,
  project text,
  tags jsonb default '[]'::jsonb,
  status text,
  created_at timestamp with time zone default now(),
  tenant_id text not null
);
create table if not exists public.change_requests (
  id text not null,
  description text,
  reason text,
  impact text,
  budget text,
  timeline text,
  status text,
  request_date date,
  created_at timestamp with time zone default now(),
  tenant_id text not null
);
create table if not exists public.channel_messages (
  id text not null,
  tenant_id text not null,
  created_at timestamp with time zone default now(),
  payload jsonb default '{}'::jsonb not null
);
create table if not exists public.channel_seen (
  tenant_id text not null,
  project_id text not null,
  user_email text not null,
  last_seen_at timestamp with time zone default now() not null
);
create table if not exists public.deliverables (
  id text not null,
  name text,
  project text,
  dept text,
  owner text,
  reviewer text,
  approver text,
  priority text,
  hours numeric,
  budget numeric,
  start_date date,
  due_date date,
  status text,
  revision text,
  client_approval text,
  internal_approval text,
  tenant_id text not null
);
create table if not exists public.email_prefs (
  tenant_id text not null,
  user_email text not null,
  mode text default 'high'::text not null,
  updated_at timestamp with time zone default now() not null
);
create table if not exists public.id_counters (
  tenant_id text not null,
  prefix text not null,
  next_value integer default 1 not null
);
create table if not exists public.invoices (
  id text not null,
  project_id text not null,
  invoice_date date,
  due_date date,
  received_date date,
  amount numeric default 0,
  status text default 'Pending'::text,
  recorded_by text,
  locked boolean default false not null,
  locked_at timestamp with time zone,
  locked_by text,
  auto_generated boolean default false not null,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  tenant_id text not null
);
create table if not exists public.issues (
  id text not null,
  project text,
  raised_by text,
  assignee text,
  severity text,
  priority text,
  root text,
  due date,
  status text,
  created_at timestamp with time zone default now(),
  tenant_id text not null,
  tags jsonb default '[]'::jsonb not null,
  pending_status text,
  sign_off_requested_by text,
  sign_off_requested_at timestamp with time zone,
  signed_off_by text,
  signed_off_at text,
  added_by text,
  added_at timestamp with time zone,
  remarks jsonb default '[]'::jsonb not null
);
create table if not exists public.library_docs (
  id text not null,
  name text,
  industry text,
  used_in text,
  function text,
  added_on date,
  created_at timestamp with time zone default now(),
  tenant_id text not null,
  file_path text,
  file_name text,
  file_size bigint,
  uploaded_at timestamp with time zone default now(),
  status text default 'Pending Approval'::text,
  uploaded_by text
);
create table if not exists public.login_logs (
  id text not null,
  tenant_id text not null,
  user_email text not null,
  user_name text,
  at timestamp with time zone default now() not null
);
create table if not exists public.mkt_accounts (
  tenant_id text not null,
  brand text not null,
  page_id text,
  page_name text,
  ig_id text,
  ig_name text,
  ad_account_id text,
  ad_account_name text,
  currency text,
  wa_phone_id text,
  wa_number text,
  updated_at timestamp with time zone default now() not null
);
create table if not exists public.mkt_ads (
  tenant_id text not null,
  brand text not null,
  campaign_id text not null,
  campaign text,
  date date not null,
  spend numeric default 0 not null,
  impressions integer default 0 not null,
  reach integer default 0 not null,
  clicks integer default 0 not null,
  leads integer default 0 not null
);
create table if not exists public.mkt_daily (
  tenant_id text not null,
  brand text not null,
  channel text not null,
  date date not null,
  followers integer,
  reach integer,
  engagement integer
);
create table if not exists public.mkt_leads (
  id uuid default gen_random_uuid() not null,
  tenant_id text not null,
  brand text not null,
  source text not null,
  external_id text not null,
  name text,
  phone text,
  email text,
  details jsonb default '{}'::jsonb not null,
  received_at timestamp with time zone default now() not null,
  crm_lead_id text
);
create table if not exists public.mkt_messages (
  tenant_id text not null,
  id text not null,
  brand text not null,
  contact text not null,
  contact_name text,
  direction text not null,
  body text,
  status text,
  at timestamp with time zone default now() not null,
  sent_by text
);
create table if not exists public.mkt_posts (
  tenant_id text not null,
  brand text not null,
  channel text not null,
  id text not null,
  date date not null,
  title text,
  reach integer default 0 not null,
  engagement integer default 0 not null
);
create table if not exists public.mkt_schedule (
  id uuid default gen_random_uuid() not null,
  tenant_id text not null,
  brand text not null,
  channels text[] not null,
  caption text default ''::text not null,
  media_url text,
  publish_at timestamp with time zone not null,
  status text default 'draft'::text not null,
  created_by text,
  approved_by text,
  results jsonb default '{}'::jsonb not null,
  error text,
  claimed_at timestamp with time zone,
  created_at timestamp with time zone default now() not null
);
create table if not exists public.mkt_sync_log (
  tenant_id text not null,
  brand text not null,
  ran_at timestamp with time zone default now() not null,
  ok boolean not null,
  note text
);
create table if not exists public.monthly_plans (
  tenant_id text not null,
  project_id text not null,
  month text not null,
  rows jsonb default '[]'::jsonb not null,
  updated_at timestamp with time zone default now()
);
create table if not exists public.notifications (
  id text not null,
  payload jsonb default '{}'::jsonb not null,
  created_at timestamp with time zone default now(),
  tenant_id text not null
);
create table if not exists public.phase_trees (
  project_id text not null,
  tree jsonb default '[]'::jsonb not null,
  updated_at timestamp with time zone default now(),
  tenant_id text not null,
  version integer default 1 not null
);
create table if not exists public.platform_users (
  email text not null,
  tenant_id text,
  is_platform_superadmin boolean default false not null,
  is_tenant_owner boolean default false not null,
  created_at timestamp with time zone default now() not null
);
create table if not exists public.projects (
  id text not null,
  name text not null,
  client text,
  category text,
  industry text,
  no_of_sbu integer,
  consulting_category text,
  engagement text,
  start_date date,
  end_date date,
  monthly_fee numeric default 0,
  strategic_lead text,
  project_head text,
  pm text,
  associate text,
  clients jsonb default '[]'::jsonb,
  client_location text,
  client_website text,
  client_software jsonb default '[]'::jsonb,
  status text,
  priority text,
  billing text,
  billing_due_date date,
  completion integer default 0,
  risk text,
  sla text,
  margin numeric,
  payment_status text,
  visits_month integer default 0,
  visits_total integer default 0,
  confirmed boolean default false,
  extension jsonb,
  special_request jsonb,
  payment_receipts jsonb default '[]'::jsonb,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  tenant_id text not null,
  team jsonb default '[]'::jsonb,
  guests jsonb default '[]'::jsonb,
  direct_cost numeric default 0
);
create table if not exists public.push_subscriptions (
  endpoint text not null,
  tenant_id text not null,
  user_email text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamp with time zone default now() not null
);
create table if not exists public.risks (
  id text not null,
  project text,
  description text,
  owner text,
  prob text,
  impact text,
  mitigation text,
  target date,
  status text,
  created_at timestamp with time zone default now(),
  tenant_id text not null,
  support_by text,
  added_by text,
  added_at timestamp with time zone,
  remarks jsonb default '[]'::jsonb not null,
  docs jsonb default '[]'::jsonb not null
);
create table if not exists public.staff_tickets (
  tenant_id text not null,
  id text not null,
  client_id text not null,
  data jsonb not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);
create table if not exists public.team (
  name text not null,
  role text,
  dept text,
  util integer,
  avail text,
  capacity text,
  tenant_id text not null
);
create table if not exists public.tenants (
  id text not null,
  name text not null,
  slug text not null,
  status text default 'Active'::text not null,
  owner_email text,
  created_at timestamp with time zone default now() not null
);

-- ===== Functions =====

CREATE OR REPLACE FUNCTION public.app_bootstrap()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select not exists (select 1 from public.admin_data a
    where a.key='users' and jsonb_typeof(a.value)='array' and jsonb_array_length(a.value) > 0
      and a.tenant_id::text = public.current_tenant_id()::text);
$function$;
CREATE OR REPLACE FUNCTION public.app_can_view_crm()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with cfg as (
    select coalesce(d.value->'designations', '["BD","HR","Accounts"]'::jsonb) as des,
           coalesce(d.value->'levels', '["L1","L2"]'::jsonb) as lv
    from (select 1) x
    left join public.admin_data d on d.key = 'crmAccess' and d.tenant_id::text = public.current_tenant_id()::text
  )
  select coalesce((
    select public.app_is_super_admin()
        or ( m.u is not null and coalesce(m.u->>'type','') <> 'Client' and (
               exists (select 1 from jsonb_array_elements_text(cfg.des) t where lower(trim(t)) = lower(trim(coalesce(m.u->>'designation',''))))
            or exists (select 1 from jsonb_array_elements_text(cfg.lv)  t where t = public.app_my_level()) ) )
    from (select public.app_me() u) m, cfg limit 1), false);
$function$;
CREATE OR REPLACE FUNCTION public.app_crm_rank(sect text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when public.app_in_dept('bd') then public.app_crm_rank_base(sect) else 0 end;
$function$;
CREATE OR REPLACE FUNCTION public.app_crm_rank_base(sect text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select public.app_me() u, public.app_my_level() lvl),
  cfg as (select d.value v from public.admin_data d where d.key = 'crmAccess' and d.tenant_id::text = public.current_tenant_id()::text limit 1)
  select case
    when public.app_is_super_admin() then 3
    when (select u from me) is null or coalesce((select u from me)->>'type','') = 'Client' then 0
    when not public.app_in_dept('bd') then 0
    when (select jsonb_typeof(v->'rules') from cfg) = 'array' then coalesce((
        select max(case lower(coalesce(r->'rights'->>sect,'')) when 'full' then 3 when 'edit' then 2 when 'view' then 1 else 0 end)
        from jsonb_array_elements((select v->'rules' from cfg)) r, me
        where (r->>'kind' = 'designation' and lower(trim(r->>'name')) = lower(trim(coalesce(me.u->>'designation',''))))
           or (r->>'kind' = 'level' and r->>'name' = me.lvl)), 0)
    else case when
         exists (select 1 from jsonb_array_elements_text(coalesce((select v->'designations' from cfg), '["BD","HR","Accounts"]'::jsonb)) t, me
                  where lower(trim(t)) = lower(trim(coalesce(me.u->>'designation',''))))
      or exists (select 1 from jsonb_array_elements_text(coalesce((select v->'levels' from cfg), '["L1","L2"]'::jsonb)) t, me
                  where t = me.lvl)
      then 1 else 0 end
  end;
$function$;
CREATE OR REPLACE FUNCTION public.app_in_dept(d text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select public.app_me() u),
  cfg as (select x.value v from public.admin_data x where x.key = 'deptMap' and x.tenant_id::text = public.current_tenant_id()::text limit 1),
  who as (select lower(coalesce(me.u->>'email','')) em, lower(trim(coalesce(me.u->>'designation',''))) des, lower(trim(coalesce(me.u->>'dept',''))) dp from me)
  select case
    when public.app_is_super_admin() then true
    when not coalesce((select (v->>'enabled')::boolean from cfg), false) then true
    when (select u from me) is null or coalesce((select u from me)->>'type','') = 'Client' then false
    when exists (select 1 from cfg, jsonb_array_elements(case when jsonb_typeof(cfg.v->'excluded') = 'array' then cfg.v->'excluded' else '[]'::jsonb end) e, who
                 where e->>'deptId' = d and lower(coalesce(e->>'email','')) = who.em) then false
    else coalesce(
      exists (select 1 from cfg, jsonb_array_elements(case when jsonb_typeof(cfg.v->'members') = 'array' then cfg.v->'members' else '[]'::jsonb end) m, who
              where m->>'deptId' = d and lower(coalesce(m->>'email','')) = who.em)
      or exists (select 1 from cfg, who, jsonb_object_keys(case when jsonb_typeof(cfg.v->'designations'->d) = 'object' then cfg.v->'designations'->d else '{}'::jsonb end) k
                 where lower(trim(k)) = who.des and who.des <> '')
      or exists (select 1 from cfg, who
                 where who.dp <> '' and (
                   exists (select 1 from jsonb_array_elements(case when jsonb_typeof(cfg.v->'departments') = 'array' then cfg.v->'departments' else '[]'::jsonb end) dd
                           where dd->>'id' = d and lower(trim(coalesce(dd->>'name',''))) = who.dp)
                   or (d = 'staffing' and who.dp ~ 'staffing')
                   or (d = 'bd' and who.dp ~ '(^|[^a-z])bd([^a-z]|$)|business development'))),
      false)
  end;
$function$;
CREATE OR REPLACE FUNCTION public.app_is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select public.app_me() u),
  lvl as (select coalesce(me.u->>'permissionOverride',
            (select d.value->>(me.u->>'designation') from public.admin_data d
             where d.key='designationLevel' and d.tenant_id::text = public.current_tenant_id()::text limit 1)) l, me.u
          from me)
  select coalesce((select u is not null and coalesce(u->>'type','')<>'Client'
           and (l='Super Admin' or (coalesce(u->>'designation','') not in ('Strategic Lead','Project Head') and l='Admin'))
         from lvl), false);
$function$;
CREATE OR REPLACE FUNCTION public.app_is_client()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(public.app_me()->>'type','') = 'Client';
$function$;
CREATE OR REPLACE FUNCTION public.app_is_super_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select public.app_me() u)
  select coalesce((
    select u is not null and coalesce(u->>'type','') <> 'Client'
       and coalesce(u->>'permissionOverride',
             (select d.value->>(u->>'designation') from public.admin_data d
               where d.key = 'designationLevel' and d.tenant_id::text = public.current_tenant_id()::text limit 1)) = 'Super Admin'
    from me), false);
$function$;
CREATE OR REPLACE FUNCTION public.app_me()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select u from public.admin_data a cross join lateral jsonb_array_elements(a.value) u
  where a.key='users' and jsonb_typeof(a.value)='array'
    and a.tenant_id::text = public.current_tenant_id()::text
    and lower(u->>'email') = lower(auth.jwt()->>'email')
    and u->>'status'='Active'
  limit 1;
$function$;
CREATE OR REPLACE FUNCTION public.app_mkt_brand(b text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.app_is_super_admin() or exists (
    select 1 from public.admin_data a
    where a.key = 'mktAccess' and a.tenant_id::text = public.current_tenant_id()::text
      and coalesce(a.value->'brands'->lower(coalesce(public.app_me()->>'email','')), '[]'::jsonb) ? b);
$function$;
CREATE OR REPLACE FUNCTION public.app_mkt_rank(sect text)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
CREATE OR REPLACE FUNCTION public.app_my_level()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(
           nullif(x.u->>'level',''),
           (select d.value->>(x.u->>'designation') from public.admin_data d
             where d.key = 'designationHierarchyLevel' and d.tenant_id::text = public.current_tenant_id()::text limit 1),
           case x.u->>'designation' when 'Strategic Lead' then 'L1' when 'Project Head' then 'L2'
                when 'Project Manager' then 'L3' when 'BD' then 'L3' when 'Associate' then 'L4' end,
           '')
  from (select public.app_me() u) x;
$function$;
CREATE OR REPLACE FUNCTION public.app_pick(j jsonb, keys text[])
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select coalesce(jsonb_object_agg(k, j->k) filter (where j ? k), '{}'::jsonb) from unnest(keys) k;
$function$;
CREATE OR REPLACE FUNCTION public.app_portal_client()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when coalesce(me.u->>'type','') = 'Client' then nullif(me.u->>'staffClient','') end from (select public.app_me() u) me;
$function$;
CREATE OR REPLACE FUNCTION public.app_staff_any()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select greatest(public.app_staff_rank('clients'), public.app_staff_rank('onboarding'), public.app_staff_rank('hiring'),
    public.app_staff_rank('deployment'), public.app_staff_rank('visits'), public.app_staff_rank('payrolls'),
    public.app_staff_rank('billing'), public.app_staff_rank('report'));
$function$;
CREATE OR REPLACE FUNCTION public.app_staff_rank(sect text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when public.app_in_dept('staffing') then public.app_staff_rank_base(sect) else 0 end;
$function$;
CREATE OR REPLACE FUNCTION public.app_staff_rank_base(sect text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select public.app_me() u, public.app_my_level() lvl),
  cfg as (select d.value v from public.admin_data d where d.key = 'staffAccess' and d.tenant_id::text = public.current_tenant_id()::text limit 1)
  select case
    when public.app_is_super_admin() then 3
    when (select u from me) is null or coalesce((select u from me)->>'type','') = 'Client' then 0
    when (select jsonb_typeof(v->'rules') from cfg) = 'array' then coalesce((
        select max(case when sect = 'worklog'
          then (select case when max(case lower(coalesce(kv.value,'')) when 'full' then 3 when 'edit' then 2 when 'view' then 1 else 0 end) >= 1 then 2 else 0 end
                from jsonb_each_text(coalesce(r->'rights','{}'::jsonb)) kv)
          else case lower(coalesce(r->'rights'->>sect,'')) when 'full' then 3 when 'edit' then 2 when 'view' then 1 else 0 end end)
        from jsonb_array_elements((select v->'rules' from cfg)) r, me
        where (r->>'kind' = 'designation' and lower(trim(r->>'name')) = lower(trim(coalesce(me.u->>'designation',''))))
           or (r->>'kind' = 'level' and r->>'name' = me.lvl)), 0)
    else case when exists (select 1 from me where me.lvl in ('L1','L2')) then (case when sect = 'worklog' then 2 else 1 end) else 0 end
  end;
$function$;
CREATE OR REPLACE FUNCTION public.app_staff_rows(k text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select case when jsonb_typeof(a.value) = 'array' then a.value end from public.admin_data a
    where a.key = k and a.tenant_id::text = public.current_tenant_id()::text limit 1), '[]'::jsonb);
$function$;
CREATE OR REPLACE FUNCTION public.app_staff_rows_own()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(public.app_staff_rows('staff:clients')) x where x->>'id' = public.app_portal_client();
$function$;
CREATE OR REPLACE FUNCTION public.app_ticket_approver()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.app_is_super_admin() or (public.app_staff_any() >= 1 and public.app_my_level() = 'L1');
$function$;
CREATE OR REPLACE FUNCTION public.app_ticket_public(d jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select (d - 'resolution' - 'approval' - 'thread' - 'history' - 'assignee')
    || jsonb_build_object(
      'status', public.app_ticket_state(d),
      'assignee', case when d->'assignee'->>'name' is null then null else jsonb_build_object('name', d->'assignee'->>'name') end,
      'resolution', case when d->'approval'->>'on' is not null then public.app_pick(d->'resolution', array['text','by','on']) end,
      'approval', case when d->'approval'->>'on' is not null then public.app_pick(d->'approval', array['on']) end,
      'thread', coalesce((select jsonb_agg(public.app_pick(x, array['at','by','side','text']) order by n) from jsonb_array_elements(coalesce(d->'thread','[]'::jsonb)) with ordinality t(x,n) where not coalesce((x->>'internal')::boolean,false)), '[]'::jsonb),
      'history', coalesce((select jsonb_agg(public.app_pick(x, array['at','side','action','note']) order by n) from jsonb_array_elements(coalesce(d->'history','[]'::jsonb)) with ordinality t(x,n) where not coalesce((x->>'internal')::boolean,false)), '[]'::jsonb));
$function$;
CREATE OR REPLACE FUNCTION public.app_ticket_resolver()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select public.app_me() u, public.app_my_level() lvl),
  cfg as (select d.value v from public.admin_data d where d.key = 'staffAccess' and d.tenant_id::text = public.current_tenant_id()::text limit 1),
  des as (select lower(trim(coalesce(me.u->>'designation',''))) d from me)
  select public.app_is_super_admin() or (public.app_staff_any() >= 1 and (
       (select d from des) in ('operations manager','staffing in-charge')
    or exists (select 1 from cfg, me, des, jsonb_array_elements(case when jsonb_typeof(cfg.v->'rules') = 'array' then cfg.v->'rules' else '[]'::jsonb end) r
               where r->>'role' in ('L2','L3') and ((r->>'kind' = 'designation' and lower(trim(r->>'name')) = des.d) or (r->>'kind' = 'level' and r->>'name' = me.lvl)))));
$function$;
CREATE OR REPLACE FUNCTION public.app_ticket_state(d jsonb)
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$
  select case when d->>'status' = 'Awaiting client' and public.app_today() - (d->'approval'->>'on')::date > 7 then 'Closed' else d->>'status' end;
$function$;
CREATE OR REPLACE FUNCTION public.app_today()
 RETURNS date
 LANGUAGE sql
 STABLE
AS $function$ select (now() at time zone 'Asia/Kolkata')::date; $function$;
CREATE OR REPLACE FUNCTION public.app_visible_project_ids()
 RETURNS SETOF text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as materialized (select public.app_me() u, public.app_is_admin() adm, public.app_my_level() lvl),
  flags as materialized (select u, adm, lvl, (coalesce(u->>'type','') = 'Client') as is_client from me)
  select p.id::text from public.projects p cross join flags f
  where p.tenant_id::text = public.current_tenant_id()::text
    and ( f.adm
       or ( f.u is not null and not f.is_client and f.lvl in ('L1','L2') )
       or ( f.is_client and p.id::text = f.u->>'project' )
       or ( f.u is not null and not f.is_client and (
              exists (select 1 from jsonb_array_elements(coalesce(to_jsonb(p.team),'[]'::jsonb)) t where t->>'name' = f.u->>'name')
           or coalesce(to_jsonb(p.guests),'[]'::jsonb) ? (f.u->>'name') ) ) );
$function$;
CREATE OR REPLACE FUNCTION public.app_visible_project_names()
 RETURNS SETOF text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p.name from public.projects p where p.id::text in (select public.app_visible_project_ids());
$function$;
CREATE OR REPLACE FUNCTION public.can_write_feedback()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.admin_data a
    cross join lateral jsonb_array_elements(a.value) u
    where a.key = 'users'
      and a.tenant_id::text = public.current_tenant_id()::text
      and lower(u->>'email') = lower(auth.jwt() ->> 'email')
      and u->>'status' = 'Active'
      and coalesce(u->>'type', '') <> 'Client'
      and (
        coalesce(u->>'permissionOverride', (select d.value ->> (u->>'designation')
                 from public.admin_data d where d.key = 'designationLevel' and d.tenant_id::text = a.tenant_id::text limit 1), '') = 'Super Admin'
        or case
             when exists (select 1 from public.admin_data f where f.key = 'feedbackAccess'
                          and f.tenant_id::text = a.tenant_id::text
                          and f.value ? lower(auth.jwt() ->> 'email'))
             then (select coalesce((f.value -> lower(auth.jwt() ->> 'email') ->> 'edit')::boolean, false)
                          or coalesce((f.value -> lower(auth.jwt() ->> 'email') ->> 'comment')::boolean, false)
                   from public.admin_data f where f.key = 'feedbackAccess' and f.tenant_id::text = a.tenant_id::text limit 1)
             else coalesce(u->>'permissionOverride', (select d.value ->> (u->>'designation')
                          from public.admin_data d where d.key = 'designationLevel' and d.tenant_id::text = a.tenant_id::text limit 1), '')
                  in ('Admin', 'Manager')
           end
      )
  );
$function$;
CREATE OR REPLACE FUNCTION public.can_write_incentives()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.app_me() is not null and not public.app_is_client();
$function$;
CREATE OR REPLACE FUNCTION public.client_can_read_phase_doc(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.phase_trees t
    cross join lateral jsonb_array_elements(case when jsonb_typeof(t.tree) = 'array' then t.tree else '[]'::jsonb end) ph
    cross join lateral jsonb_array_elements(coalesce(ph->'milestones','[]'::jsonb)) ms
    where t.tenant_id::text = public.current_tenant_id()::text
      and t.project_id::text = public.app_me()->>'project'
      and (
        ( ms->>'status' in ('Completed','Implemented')
          and exists (select 1 from jsonb_array_elements(coalesce(ms->'docs','[]'::jsonb)) d where d->>'path' = p_name) )
        or exists (
          select 1 from jsonb_array_elements(coalesce(ms->'subtasks','[]'::jsonb)) st
          where st->>'status' in ('Completed','Implemented')
            and exists (select 1 from jsonb_array_elements(coalesce(st->'docs','[]'::jsonb)) d where d->>'path' = p_name) )
      )
  );
$function$;
CREATE OR REPLACE FUNCTION public.client_visible_users()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with a as (select value v from public.admin_data
             where key='users' and tenant_id::text = public.current_tenant_id()::text limit 1),
  pr as (select p.* from public.projects p
         where p.tenant_id::text = public.current_tenant_id()::text
           and p.id::text = public.app_me()->>'project')
  select case when public.app_me() is null then '[]'::jsonb else
    coalesce((select jsonb_agg(u - 'password') from a cross join lateral jsonb_array_elements(a.v) u
      where lower(u->>'email') = lower(auth.jwt()->>'email')
         or (u->>'name') in (select t->>'name' from pr cross join lateral jsonb_array_elements(coalesce(to_jsonb(pr.team),'[]'::jsonb)) t)
         or (coalesce(u->>'type','')='Client' and u->>'project' = public.app_me()->>'project')), '[]'::jsonb) end;
$function$;
CREATE OR REPLACE FUNCTION public.crm_section(k text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case k when 'crm:leads' then 'leads' when 'crm:locations' then 'leads' when 'crm:opps' then 'opps'
                when 'crm:contacts' then 'contacts' when 'crm:clients' then 'clients' when 'crm:proposals' then 'proposals'
                when 'crm:mous' then 'mous' when 'crm:events' then 'calendar' else '' end;
$function$;
CREATE OR REPLACE FUNCTION public.current_tenant_id()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select tenant_id from public.platform_users where email = lower(coalesce(auth.jwt()->>'email','')) limit 1;
$function$;
CREATE OR REPLACE FUNCTION public.generate_monthly_invoices()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  p record;
  target_day int;
  last_day_this_month int;
  computed_due date;
begin
  for p in
    select id, tenant_id, monthly_fee, billing_due_date
    from public.projects
    where billing_due_date is not null
      and billing = 'Monthly'
      -- Stop auto-generating once a project is closed -- there's nothing left to bill. Previously
      -- this looped every project with a billing_due_date regardless of status, so a Completed/
      -- Terminated/Dropped project would keep spinning up new "Pending" invoices forever.
      and status not in ('Completed', 'Terminated', 'Dropped')
  loop
    target_day := extract(day from p.billing_due_date)::int;
    last_day_this_month := extract(day from (date_trunc('month', current_date) + interval '1 month - 1 day'))::int;
    if target_day = least(target_day, last_day_this_month) and extract(day from current_date)::int = least(target_day, last_day_this_month) then
      computed_due := date_trunc('month', current_date)::date + (least(target_day, last_day_this_month) - 1);
      if not exists (
        select 1 from public.invoices
        where project_id = p.id
          and auto_generated = true
          and due_date = computed_due
      ) then
        -- Fix (2026-09-01): this insert never set tenant_id, which is NOT NULL on invoices (every
        -- table's tenant_id is required for RLS). Every single firing since this cron was created
        -- crashed on that constraint (verified via cron.job_run_details -- 4 for 4 failures across
        -- every monthly-billing project's own billing day), so no auto-generated invoice has ever
        -- actually been created; the missing due dates were quietly invisible everywhere Collections
        -- Aging reads from (Dashboard, Reports, Billing Tracker). Backfilled the 4 that already
        -- failed in a separate one-off insert -- this fix only prevents it recurring going forward.
        insert into public.invoices (id, tenant_id, project_id, invoice_date, due_date, amount, status, auto_generated, recorded_by)
        values (
          'INV-' || to_char(now(), 'YYMMDD') || '-' || substr(md5(p.id || now()::text), 1, 5),
          p.tenant_id, p.id, current_date, computed_due, coalesce(p.monthly_fee, 0), 'Pending', true, 'Auto-generated'
        );
      end if;
    end if;
  end loop;
end;
$function$;
CREATE OR REPLACE FUNCTION public.has_capability(p_module text, p_min text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_email text := lower(coalesce(auth.jwt()->>'email',''));
  v_tenant text := current_tenant_id();
  v_users jsonb;
  v_matrix jsonb;
  v_designation_level jsonb;
  v_user jsonb;
  v_level text;
  v_col text;
  v_cap text;
  v_default_designation_level jsonb := '{
    "Associate":"Officer","Project Manager":"Manager","BD":"Manager",
    "Project Head":"Admin","Strategic Lead":"Super Admin"
  }'::jsonb;
  v_default_matrix jsonb := '{
    "Project Master":         {"Officer":"View","Manager":"Edit","Admin":"Approve","Super Admin":"Full","Client":"None"},
    "Phase Management":       {"Officer":"Edit","Manager":"Edit","Admin":"Approve","Super Admin":"Full","Client":"None"},
    "Deliverables":           {"Officer":"Edit","Manager":"Approve","Admin":"Approve","Super Admin":"Full","Client":"None"},
    "Financials & Billing":   {"Officer":"None","Manager":"View","Admin":"Edit","Super Admin":"Full","Client":"None"},
    "Risk / Issue / Change":  {"Officer":"View","Manager":"Edit","Admin":"Approve","Super Admin":"Full","Client":"None"},
    "Team Management":        {"Officer":"View","Manager":"View","Admin":"Edit","Super Admin":"Full","Client":"None"},
    "Reports":                {"Officer":"View","Manager":"View","Admin":"View","Super Admin":"Full","Client":"None"},
    "Documents":              {"Officer":"Edit","Manager":"Edit","Admin":"Edit","Super Admin":"Full","Client":"None"},
    "Client Portal":          {"Officer":"None","Manager":"View","Admin":"Edit","Super Admin":"Full","Client":"Edit"},
    "Administration":         {"Officer":"None","Manager":"None","Admin":"View","Super Admin":"Full","Client":"None"}
  }'::jsonb;
  v_rank jsonb := '{"None":0,"View":1,"Edit":2,"Approve":3,"Full":4}'::jsonb;
begin
  if v_email = '' or v_tenant is null then return false; end if;
  if is_platform_superadmin() then return true; end if;

  select value into v_users from public.admin_data where tenant_id = v_tenant and key = 'users';
  select value into v_matrix from public.admin_data where tenant_id = v_tenant and key = 'matrix';
  select value into v_designation_level from public.admin_data where tenant_id = v_tenant and key = 'designationLevel';
  v_matrix := coalesce(v_matrix, v_default_matrix);
  v_designation_level := coalesce(v_designation_level, v_default_designation_level);

  select u into v_user from jsonb_array_elements(coalesce(v_users, '[]'::jsonb)) u
    where lower(u->>'email') = v_email
    limit 1;
  if v_user is null or coalesce(v_user->>'status','Active') != 'Active' then return false; end if;

  if coalesce(v_user->>'type','') = 'Client' then
    v_col := 'Client';
  else
    v_level := coalesce(v_user->>'permissionOverride', v_designation_level->>(v_user->>'designation'));
    if v_level is null then return false; end if;
    v_col := v_level;
  end if;

  v_cap := coalesce(v_matrix #>> array[p_module, v_col], 'None');
  return coalesce((v_rank->v_cap)::int, 0) >= coalesce((v_rank->p_min)::int, 0);
end;
$function$;
CREATE OR REPLACE FUNCTION public.is_platform_superadmin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select is_platform_superadmin from public.platform_users where email = lower(coalesce(auth.jwt()->>'email',''))), false);
$function$;
CREATE OR REPLACE FUNCTION public.mkt_push_lead(p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
CREATE OR REPLACE FUNCTION public.mkt_schedule_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
CREATE OR REPLACE FUNCTION public.next_seq_id(p_prefix text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tenant text := current_tenant_id();
  v_n int;
begin
  if v_tenant is null then
    raise exception 'Not authenticated.';
  end if;
  insert into public.id_counters (tenant_id, prefix, next_value)
  values (v_tenant, p_prefix, 2)
  on conflict (tenant_id, prefix) do update set next_value = id_counters.next_value + 1
  returning next_value - 1 into v_n;
  return p_prefix || '-' || lpad(v_n::text, 3, '0');
end;
$function$;
CREATE OR REPLACE FUNCTION public.self_provision_signup(p_company_code text, p_name text, p_phone text, p_designation text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_email text := lower(coalesce(auth.jwt()->>'email',''));
  v_tenant_id text;
  v_designation text := coalesce(nullif(p_designation,''), 'Associate');
  v_new_user jsonb;
  v_name text;
begin
  if v_email = '' then raise exception 'Not authenticated.'; end if;

  select id into v_tenant_id from public.tenants where lower(slug) = lower(trim(p_company_code)) and status='Active';
  if v_tenant_id is null then
    raise exception 'We could not find an organization with that company code. Check with your admin, or contact hello@rosbinlabs.com to set one up.';
  end if;

  if exists (select 1 from public.platform_users where email = v_email) then
    raise exception 'An account for this email already exists.';
  end if;

  insert into public.platform_users(email, tenant_id, is_platform_superadmin, is_tenant_owner)
  values (v_email, v_tenant_id, false, false);

  v_name := coalesce(nullif(p_name,''), split_part(v_email,'@',1));
  v_new_user := jsonb_build_object(
    'id', 'USR-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
    'name', v_name,
    'email', v_email,
    'phone', coalesce(p_phone,''),
    'designation', v_designation,
    'status', 'Pending Approval',
    'joined', to_char(now(),'YYYY-MM-DD')
  );

  insert into public.admin_data(tenant_id, key, value)
  values (v_tenant_id, 'users', jsonb_build_array(v_new_user))
  on conflict (tenant_id, key) do update
    set value = admin_data.value || v_new_user;

  insert into public.notifications (tenant_id, id, payload)
  values (
    v_tenant_id,
    'NOTIF-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
    jsonb_build_object(
      'id', 'NOTIF-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
      'when', to_char(now(),'YYYY-MM-DD'),
      'priority', 'high',
      'type', 'User Signup Pending Approval',
      'message', v_name || ' (' || v_email || ') signed up and is waiting for an Admin/Super Admin to approve them in Administration → Users.'
    )
  );

  return v_tenant_id;
end;
$function$;
CREATE OR REPLACE FUNCTION public.staff_portal_data(p_client text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  own text := public.app_portal_client();
  cl boolean := coalesce(public.app_me()->>'type','') = 'Client';
  cid text; c jsonb; owner_name text;
  vis boolean; pay boolean; bil boolean; hir boolean; dep boolean;
begin
  if cl then cid := own;                                    -- a client only ever gets their own company
  elsif public.app_me() is not null and public.app_staff_any() >= 1 then cid := p_client;
  end if;
  if cid is null then return null; end if;
  select x into c from jsonb_array_elements(public.app_staff_rows('staff:clients')) x where x->>'id' = cid;
  if c is null then return null; end if;
  -- Staff previewing see only the parts their own Staffing rights allow.
  vis := cl or public.app_staff_rank('visits') >= 1;  pay := cl or public.app_staff_rank('payrolls') >= 1;
  bil := cl or public.app_staff_rank('billing') >= 1; hir := cl or public.app_staff_rank('hiring') >= 1;
  dep := cl or public.app_staff_rank('deployment') >= 1;
  select u->>'name' into owner_name from public.admin_data a cross join lateral jsonb_array_elements(a.value) u
    where a.key = 'users' and a.tenant_id::text = public.current_tenant_id()::text and lower(u->>'email') = lower(nullif(c->>'ownerEmail','')) limit 1;
  return jsonb_build_object(
    'client', public.app_pick(c, array['id','name','status','createdAt','contacts','sites','gst','pan','contractStart','contractEnd','noticeDays','agreement','portalTerms',
        'feeModel','payrollPct','otherPct','perWorkerFee','paymentTermsDays','cycleFrom','cycleTo','depts','countsUpdatedOn'])
      || jsonb_build_object('headLog', coalesce((select jsonb_agg(h - 'by') from jsonb_array_elements(case when jsonb_typeof(c->'headLog') = 'array' then c->'headLog' else '[]'::jsonb end) h), '[]'::jsonb)),
    'contact', owner_name,
    'moves', case when dep then coalesce((select jsonb_agg(public.app_pick(x, array['id','clientId','deptId','type','count','date'])) from jsonb_array_elements(public.app_staff_rows('staff:moves')) x where x->>'clientId' = cid), '[]'::jsonb) else '[]'::jsonb end,
    'openings', case when hir then coalesce((select jsonb_agg(public.app_pick(x, array['id','dept','position','needed','filled','dateNeeded','status','createdAt','closedOn'])) from jsonb_array_elements(public.app_staff_rows('staff:openings')) x where x->>'clientId' = cid), '[]'::jsonb) else '[]'::jsonb end,
    'visits', case when vis then coalesce((select jsonb_agg(public.app_pick(x, array['id','date','month','status'])
        || jsonb_build_object('report', case when x->>'status' = 'Completed' and jsonb_typeof(x->'report') = 'object' then public.app_pick(x->'report', array['satisfaction','count','openings','issues','actions','nextAction','contactMet']) end))
      from jsonb_array_elements(public.app_staff_rows('staff:visits')) x where x->>'clientId' = cid), '[]'::jsonb) else '[]'::jsonb end,
    'payrolls', case when pay then coalesce((select jsonb_agg(public.app_pick(x, array['month','headcountPaid']) || jsonb_build_object(
        'salaryOn', x->'steps'->'salary'->>'on', 'paidOn', x->'steps'->'paid'->>'on', 'mailedOn', x->'stat'->>'mailedOn',
        'items', coalesce((select jsonb_agg(public.app_pick(i, array['title','done'])) from jsonb_array_elements(case when jsonb_typeof(x->'stat'->'items') = 'array' then x->'stat'->'items' else '[]'::jsonb end) i), '[]'::jsonb)))
      from jsonb_array_elements(public.app_staff_rows('staff:payrolls')) x where x->>'clientId' = cid), '[]'::jsonb) else '[]'::jsonb end,
    'invoices', case when bil then coalesce((select jsonb_agg(public.app_pick(x, array['id','no','date','month','headcount','total','termsDays'])) from jsonb_array_elements(public.app_staff_rows('staff:invoices')) x where x->>'clientId' = cid), '[]'::jsonb) else '[]'::jsonb end,
    'receipts', case when bil then coalesce((select jsonb_agg(public.app_pick(x, array['id','invoiceId','date','amount','tds','mode','ref'])) from jsonb_array_elements(public.app_staff_rows('staff:receipts')) x where x->>'clientId' = cid), '[]'::jsonb) else '[]'::jsonb end
  );
end $function$;
CREATE OR REPLACE FUNCTION public.staff_section(k text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case k
    when 'staff:clients' then 'clients' when 'staff:onboarding' then 'onboarding' when 'staff:config' then 'onboarding'
    when 'staff:openings' then 'hiring' when 'staff:moves' then 'deployment'
    when 'staff:visits' then 'visits' when 'staff:visitplans' then 'visits'
    when 'staff:payrolls' then 'payrolls'
    when 'staff:invoices' then 'billing' when 'staff:receipts' then 'billing'
    when 'staff:reports' then 'report'
    when 'staff:worklog' then 'worklog'
    else '' end;
$function$;
CREATE OR REPLACE FUNCTION public.staff_ticket_action(p_action text, p_id text DEFAULT NULL::text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me jsonb := public.app_me(); ten text := public.current_tenant_id()::text;
  cl boolean; cid text; t record; d jsonb; st text; nm text; em text; side text;
  txt text := trim(coalesce(p_data->>'text','')); today date := public.app_today(); now_s text := to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI');
  pr text; days int; new_id text; n int; hist_note text := ''; hist_internal boolean := false; who jsonb; rating int;
begin
  if me is null then raise exception 'Please sign in again.'; end if;
  cl := coalesce(me->>'type','') = 'Client'; cid := public.app_portal_client();
  nm := coalesce(me->>'name', me->>'email'); em := lower(me->>'email'); side := case when cl then 'client' else 'team' end;
  if cl and cid is null then raise exception 'This login is not linked to a staffing client.'; end if;
  -- Only logins an admin ticked may make changes; the rest are view only.
  if cl and coalesce(me->>'portalAct','') <> 'true' then raise exception 'This login is view only. Ask your account manager for permission to raise or comment on issues.'; end if;
  if not cl and public.app_staff_any() < 1 then raise exception 'You do not have access to Staffing.'; end if;
  if length(txt) > 4000 then raise exception 'Please keep the text under 4000 characters.'; end if;

  if p_action = 'raise' then
    if not cl then cid := p_data->>'clientId'; end if;
    if not exists (select 1 from jsonb_array_elements(public.app_staff_rows('staff:clients')) x where x->>'id' = cid) then raise exception 'Choose a client.'; end if;
    if length(trim(coalesce(p_data->>'subject',''))) < 3 then raise exception 'Give the issue a short title.'; end if;
    if length(txt) < 5 then raise exception 'Describe the issue.'; end if;
    pr := case when p_data->>'priority' in ('High','Medium','Low') then p_data->>'priority' else 'Medium' end;
    days := case pr when 'High' then 2 when 'Medium' then 5 else 10 end;
    perform pg_advisory_xact_lock(hashtext('staff_tickets:' || ten));
    select coalesce(max(nullif(regexp_replace(id, '\D', '', 'g'), '')::int), 0) + 1 into n from public.staff_tickets where tenant_id = ten;
    new_id := 'CT-' || lpad(n::text, 4, '0');
    d := jsonb_build_object('id', new_id, 'clientId', cid, 'subject', left(trim(p_data->>'subject'), 150), 'category', left(coalesce(nullif(p_data->>'category',''), 'Service'), 40),
      'priority', pr, 'description', txt, 'status', 'Open', 'raisedOn', today::text, 'due', (today + days)::text,
      'raisedBy', jsonb_build_object('name', nm, 'side', side), 'thread', '[]'::jsonb,
      'history', jsonb_build_array(jsonb_build_object('at', now_s, 'by', nm, 'side', side, 'action', 'Raised')));
    insert into public.staff_tickets (tenant_id, id, client_id, data) values (ten, new_id, cid, d);
    return new_id;
  end if;

  select * into t from public.staff_tickets s where s.tenant_id = ten and s.id = p_id for update;
  if not found or (cl and t.client_id <> cid) then raise exception 'Ticket not found.'; end if;
  d := t.data; st := public.app_ticket_state(d);
  who := jsonb_build_object('name', nm, 'email', em);

  if p_action = 'comment' then
    if length(txt) < 1 then raise exception 'Write a message.'; end if;
    d := jsonb_set(d, '{thread}', coalesce(d->'thread','[]'::jsonb) || jsonb_build_object('at', now_s, 'by', nm, 'side', side, 'text', txt, 'internal', (not cl) and coalesce((p_data->>'internal')::boolean, false)));
    update public.staff_tickets set data = d, updated_at = now() where tenant_id = ten and id = p_id;
    return p_id;
  elsif p_action = 'assign' then
    if cl or not (public.app_ticket_resolver() or public.app_ticket_approver()) then raise exception 'Only the In-charge, Operations Manager or L1 can assign.'; end if;
    if st not in ('Open','In progress') then raise exception 'This ticket can no longer be assigned.'; end if;
    d := d || jsonb_build_object('assignee', jsonb_build_object('name', p_data->>'name', 'email', lower(p_data->>'email')), 'status', 'In progress');
    hist_note := 'Handled by ' || coalesce(p_data->>'name','');
  elsif p_action = 'resolve' then
    if cl or not public.app_ticket_resolver() then raise exception 'Only the Staffing In-charge or Operations Manager can give the resolution.'; end if;
    if st not in ('Open','In progress') then raise exception 'This ticket is not open for a resolution.'; end if;
    if length(txt) < 10 then raise exception 'Write what was done to resolve it.'; end if;
    d := (d - 'approval') || jsonb_build_object('status', 'Awaiting approval', 'resolution', jsonb_build_object('text', txt, 'by', nm, 'byEmail', em, 'on', today::text));
    if d->'assignee'->>'name' is null then d := d || jsonb_build_object('assignee', who); end if;
  elsif p_action = 'approve' then
    if cl or not public.app_ticket_approver() then raise exception 'Only L1 can approve a resolution.'; end if;
    if st <> 'Awaiting approval' then raise exception 'There is no resolution waiting for approval.'; end if;
    if lower(d->'resolution'->>'byEmail') = em and not public.app_is_super_admin() then raise exception 'Someone else must approve your own resolution.'; end if;
    d := d || jsonb_build_object('status', 'Awaiting client', 'approval', jsonb_build_object('by', nm, 'byEmail', em, 'on', today::text));
  elsif p_action = 'return' then
    if cl or not public.app_ticket_approver() then raise exception 'Only L1 can send a resolution back.'; end if;
    if st <> 'Awaiting approval' then raise exception 'There is no resolution waiting for approval.'; end if;
    if length(txt) < 3 then raise exception 'Say what needs to change.'; end if;
    d := d || jsonb_build_object('status', 'In progress', 'returnNote', txt); hist_note := txt; hist_internal := true;
  elsif p_action = 'confirm' then
    if not cl then raise exception 'Only the client can confirm.'; end if;
    if st <> 'Awaiting client' then raise exception 'This ticket is not waiting for your confirmation.'; end if;
    rating := nullif(p_data->>'rating','')::int;
    if rating is null or rating < 1 or rating > 5 then raise exception 'Choose a rating from 1 to 5.'; end if;
    d := d || jsonb_build_object('status', 'Closed', 'confirm', jsonb_build_object('by', nm, 'on', today::text, 'rating', rating, 'comment', txt)); hist_note := txt;
  elsif p_action = 'reopen' then
    if not cl then raise exception 'Only the client can reopen.'; end if;
    if st <> 'Awaiting client' then raise exception 'This ticket can no longer be reopened. Raise a new one.'; end if;
    if length(txt) < 5 then raise exception 'Say what is still wrong.'; end if;
    days := case d->>'priority' when 'High' then 2 when 'Medium' then 5 else 10 end;
    d := (d - 'approval' - 'resolution') || jsonb_build_object('status', 'Open', 'due', (today + days)::text, 'reopened', coalesce((d->>'reopened')::int, 0) + 1); hist_note := txt;
  else raise exception 'Unknown action.';
  end if;

  if d ? 'returnNote' and p_action <> 'return' then d := d - 'returnNote'; end if;
  d := jsonb_set(d, '{history}', coalesce(d->'history','[]'::jsonb) || jsonb_build_object('at', now_s, 'by', nm, 'side', side, 'note', hist_note, 'internal', hist_internal,
    'action', case p_action when 'assign' then 'Assigned' when 'resolve' then 'Resolution given' when 'approve' then 'Resolution approved' when 'return' then 'Sent back for rework' when 'confirm' then 'Confirmed and closed' else 'Reopened' end));
  -- the client's timeline shows the approval, not the draft that is still waiting for it
  if p_action = 'resolve' then d := jsonb_set(d, array['history', (jsonb_array_length(d->'history') - 1)::text, 'internal'], 'true'::jsonb); end if;
  update public.staff_tickets set data = d, updated_at = now() where tenant_id = ten and id = p_id;
  return p_id;
end $function$;
CREATE OR REPLACE FUNCTION public.staff_tickets_list()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when public.app_portal_client() is not null then coalesce((select jsonb_agg(public.app_ticket_public(t.data) order by t.created_at desc) from public.staff_tickets t
        where t.tenant_id = public.current_tenant_id()::text and t.client_id = public.app_portal_client()), '[]'::jsonb)
    when coalesce(public.app_me()->>'type','') <> 'Client' and public.app_me() is not null and public.app_staff_any() >= 1 then coalesce((select jsonb_agg(t.data || jsonb_build_object('status', public.app_ticket_state(t.data)) order by t.created_at desc) from public.staff_tickets t
        where t.tenant_id = public.current_tenant_id()::text), '[]'::jsonb)
    else '[]'::jsonb end;
$function$;

-- ===== Keys and checks =====

alter table public.activity_logs add constraint activity_logs_pkey PRIMARY KEY (id);
alter table public.admin_data add constraint admin_data_pkey PRIMARY KEY (tenant_id, key);
alter table public.app_settings add constraint app_settings_pkey PRIMARY KEY (tenant_id);
alter table public.calendar_events add constraint calendar_events_pkey PRIMARY KEY (id);
alter table public.change_requests add constraint change_requests_pkey PRIMARY KEY (id);
alter table public.channel_messages add constraint channel_messages_pkey PRIMARY KEY (id);
alter table public.channel_seen add constraint channel_seen_pkey PRIMARY KEY (project_id, user_email);
alter table public.deliverables add constraint deliverables_pkey PRIMARY KEY (id);
alter table public.email_prefs add constraint email_prefs_mode_check CHECK ((mode = ANY (ARRAY['off'::text, 'high'::text, 'all'::text])));
alter table public.email_prefs add constraint email_prefs_pkey PRIMARY KEY (tenant_id, user_email);
alter table public.id_counters add constraint id_counters_pkey PRIMARY KEY (tenant_id, prefix);
alter table public.invoices add constraint invoices_pkey PRIMARY KEY (id);
alter table public.issues add constraint issues_pkey PRIMARY KEY (id);
alter table public.library_docs add constraint library_docs_pkey PRIMARY KEY (id);
alter table public.login_logs add constraint login_logs_pkey PRIMARY KEY (id);
alter table public.mkt_accounts add constraint mkt_accounts_pkey PRIMARY KEY (tenant_id, brand);
alter table public.mkt_ads add constraint mkt_ads_pkey PRIMARY KEY (tenant_id, brand, campaign_id, date);
alter table public.mkt_daily add constraint mkt_daily_pkey PRIMARY KEY (tenant_id, brand, channel, date);
alter table public.mkt_leads add constraint mkt_leads_pkey PRIMARY KEY (id);
alter table public.mkt_leads add constraint mkt_leads_tenant_id_source_external_id_key UNIQUE (tenant_id, source, external_id);
alter table public.mkt_messages add constraint mkt_messages_direction_check CHECK ((direction = ANY (ARRAY['in'::text, 'out'::text])));
alter table public.mkt_messages add constraint mkt_messages_pkey PRIMARY KEY (tenant_id, id);
alter table public.mkt_posts add constraint mkt_posts_pkey PRIMARY KEY (tenant_id, id);
alter table public.mkt_schedule add constraint mkt_schedule_pkey PRIMARY KEY (id);
alter table public.mkt_schedule add constraint mkt_schedule_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'pending'::text, 'approved'::text, 'publishing'::text, 'published'::text, 'failed'::text])));
alter table public.mkt_sync_log add constraint mkt_sync_log_pkey PRIMARY KEY (tenant_id, brand);
alter table public.monthly_plans add constraint monthly_plans_pkey PRIMARY KEY (project_id, month);
alter table public.notifications add constraint notifications_pkey PRIMARY KEY (id);
alter table public.phase_trees add constraint phase_trees_pkey PRIMARY KEY (project_id);
alter table public.platform_users add constraint platform_users_pkey PRIMARY KEY (email);
alter table public.projects add constraint projects_pkey PRIMARY KEY (id);
alter table public.push_subscriptions add constraint push_subscriptions_pkey PRIMARY KEY (endpoint);
alter table public.risks add constraint risks_pkey PRIMARY KEY (id);
alter table public.staff_tickets add constraint staff_tickets_pkey PRIMARY KEY (tenant_id, id);
alter table public.team add constraint team_pkey PRIMARY KEY (tenant_id, name);
alter table public.tenants add constraint tenants_pkey PRIMARY KEY (id);
alter table public.tenants add constraint tenants_slug_key UNIQUE (slug);

-- ===== Foreign keys =====

alter table public.admin_data add constraint admin_data_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.app_settings add constraint app_settings_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.calendar_events add constraint calendar_events_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.change_requests add constraint change_requests_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.channel_seen add constraint channel_seen_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
alter table public.channel_seen add constraint channel_seen_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.deliverables add constraint deliverables_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.invoices add constraint invoices_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
alter table public.invoices add constraint invoices_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.issues add constraint issues_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.library_docs add constraint library_docs_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.monthly_plans add constraint monthly_plans_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
alter table public.monthly_plans add constraint monthly_plans_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.notifications add constraint notifications_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.phase_trees add constraint phase_trees_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
alter table public.phase_trees add constraint phase_trees_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.platform_users add constraint platform_users_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE;
alter table public.projects add constraint projects_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.risks add constraint risks_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);
alter table public.team add constraint team_tenant_fk FOREIGN KEY (tenant_id) REFERENCES tenants(id);

-- ===== Indexes =====

CREATE INDEX activity_logs_tenant_at_idx ON public.activity_logs USING btree (tenant_id, at DESC);
CREATE INDEX activity_logs_tenant_user_idx ON public.activity_logs USING btree (tenant_id, user_email);
CREATE INDEX calendar_events_tenant_idx ON public.calendar_events USING btree (tenant_id);
CREATE INDEX change_requests_tenant_idx ON public.change_requests USING btree (tenant_id);
CREATE INDEX channel_messages_tenant_idx ON public.channel_messages USING btree (tenant_id);
CREATE INDEX deliverables_tenant_idx ON public.deliverables USING btree (tenant_id);
CREATE INDEX invoices_project_id_idx ON public.invoices USING btree (project_id);
CREATE INDEX invoices_tenant_idx ON public.invoices USING btree (tenant_id);
CREATE INDEX issues_tenant_idx ON public.issues USING btree (tenant_id);
CREATE INDEX ix_admin_data_tenant_key ON public.admin_data USING btree (tenant_id, key);
CREATE INDEX ix_calendar_tenant_date ON public.calendar_events USING btree (tenant_id, event_date);
CREATE INDEX ix_channel_msgs_tenant_time ON public.channel_messages USING btree (tenant_id, created_at DESC);
CREATE INDEX ix_channel_seen_tenant_proj ON public.channel_seen USING btree (tenant_id, project_id);
CREATE INDEX ix_deliverables_tenant_proj ON public.deliverables USING btree (tenant_id, project);
CREATE INDEX ix_invoices_tenant_proj ON public.invoices USING btree (tenant_id, project_id);
CREATE INDEX ix_issues_tenant_proj ON public.issues USING btree (tenant_id, project);
CREATE INDEX ix_monthly_plans_tenant_proj ON public.monthly_plans USING btree (tenant_id, project_id, month);
CREATE INDEX ix_notifications_tenant_time ON public.notifications USING btree (tenant_id, created_at DESC);
CREATE INDEX ix_phase_trees_tenant_proj ON public.phase_trees USING btree (tenant_id, project_id);
CREATE INDEX ix_projects_tenant ON public.projects USING btree (tenant_id, created_at);
CREATE INDEX ix_push_subs_user ON public.push_subscriptions USING btree (tenant_id, lower(user_email));
CREATE INDEX ix_risks_tenant_proj ON public.risks USING btree (tenant_id, project);
CREATE INDEX library_docs_tenant_idx ON public.library_docs USING btree (tenant_id);
CREATE INDEX login_logs_tenant_at_idx ON public.login_logs USING btree (tenant_id, at DESC);
CREATE INDEX notifications_tenant_idx ON public.notifications USING btree (tenant_id);
CREATE INDEX phase_trees_tenant_idx ON public.phase_trees USING btree (tenant_id);
CREATE INDEX projects_tenant_idx ON public.projects USING btree (tenant_id);
CREATE INDEX push_subscriptions_user_idx ON public.push_subscriptions USING btree (tenant_id, lower(user_email));
CREATE INDEX risks_tenant_idx ON public.risks USING btree (tenant_id);
CREATE INDEX team_tenant_idx ON public.team USING btree (tenant_id);

-- ===== Triggers =====

CREATE TRIGGER mkt_schedule_guard BEFORE INSERT OR UPDATE ON public.mkt_schedule FOR EACH ROW EXECUTE FUNCTION mkt_schedule_guard();

-- ===== Row level security on =====

alter table public.activity_logs enable row level security;
alter table public.admin_data enable row level security;
alter table public.app_settings enable row level security;
alter table public.calendar_events enable row level security;
alter table public.change_requests enable row level security;
alter table public.channel_messages enable row level security;
alter table public.channel_seen enable row level security;
alter table public.deliverables enable row level security;
alter table public.email_prefs enable row level security;
alter table public.id_counters enable row level security;
alter table public.invoices enable row level security;
alter table public.issues enable row level security;
alter table public.library_docs enable row level security;
alter table public.login_logs enable row level security;
alter table public.mkt_accounts enable row level security;
alter table public.mkt_ads enable row level security;
alter table public.mkt_daily enable row level security;
alter table public.mkt_leads enable row level security;
alter table public.mkt_messages enable row level security;
alter table public.mkt_posts enable row level security;
alter table public.mkt_schedule enable row level security;
alter table public.mkt_sync_log enable row level security;
alter table public.monthly_plans enable row level security;
alter table public.notifications enable row level security;
alter table public.phase_trees enable row level security;
alter table public.platform_users enable row level security;
alter table public.projects enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.risks enable row level security;
alter table public.staff_tickets enable row level security;
alter table public.team enable row level security;
alter table public.tenants enable row level security;

-- ===== Access rules =====

create policy activity_logs_tenant_isolated on public.activity_logs as PERMISSIVE for ALL to public using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy admin_data_delete_requires_admin_capability on public.admin_data as PERMISSIVE for DELETE to authenticated using ((((tenant_id = current_tenant_id()) AND has_capability('Administration'::text, 'Edit'::text)) OR is_platform_superadmin()));
create policy admin_data_select_tenant on public.admin_data as PERMISSIVE for SELECT to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy admin_data_update_requires_admin_capability on public.admin_data as PERMISSIVE for UPDATE to authenticated using ((((tenant_id = current_tenant_id()) AND has_capability('Administration'::text, 'Edit'::text)) OR is_platform_superadmin())) with check ((((tenant_id = current_tenant_id()) AND has_capability('Administration'::text, 'Edit'::text)) OR is_platform_superadmin()));
create policy admin_data_write_requires_admin_capability on public.admin_data as PERMISSIVE for INSERT to authenticated with check ((((tenant_id = current_tenant_id()) AND has_capability('Administration'::text, 'Edit'::text)) OR is_platform_superadmin()));
create policy "crm rows readable by crm viewers" on public.admin_data as PERMISSIVE for SELECT to authenticated using (((key ~~ 'crm:%'::text) AND (tenant_id = current_tenant_id()) AND (( SELECT app_crm_rank_base(crm_section(admin_data.key)) AS app_crm_rank) >= 1)));
create policy "crm rows writable by crm editors (insert)" on public.admin_data as PERMISSIVE for INSERT to authenticated with check (((key ~~ 'crm:%'::text) AND (tenant_id = current_tenant_id()) AND (( SELECT app_crm_rank_base(crm_section(admin_data.key)) AS app_crm_rank) >= 2)));
create policy "crm rows writable by crm editors (update)" on public.admin_data as PERMISSIVE for UPDATE to authenticated using (((key ~~ 'crm:%'::text) AND (tenant_id = current_tenant_id()) AND (( SELECT app_crm_rank_base(crm_section(admin_data.key)) AS app_crm_rank) >= 2))) with check (((key ~~ 'crm:%'::text) AND (tenant_id = current_tenant_id()) AND (( SELECT app_crm_rank_base(crm_section(admin_data.key)) AS app_crm_rank) >= 2)));
create policy "feedback rows writable by feedback staff (insert)" on public.admin_data as PERMISSIVE for INSERT to authenticated with check (((key ~~ 'cf:%'::text) AND (tenant_id = current_tenant_id()) AND can_write_feedback()));
create policy "feedback rows writable by feedback staff (update)" on public.admin_data as PERMISSIVE for UPDATE to authenticated using (((key ~~ 'cf:%'::text) AND (tenant_id = current_tenant_id()) AND can_write_feedback())) with check (((key ~~ 'cf:%'::text) AND (tenant_id = current_tenant_id()) AND can_write_feedback()));
create policy "incentive rows writable by active staff (insert)" on public.admin_data as PERMISSIVE for INSERT to authenticated with check ((((key ~~ 'inc:%'::text) OR (key ~~ 'onsite:%'::text) OR (key ~~ 'err:%'::text) OR (key ~~ 'crmrsvp:%'::text)) AND (tenant_id = current_tenant_id()) AND ( SELECT can_write_incentives() AS can_write_incentives)));
create policy "incentive rows writable by active staff (update)" on public.admin_data as PERMISSIVE for UPDATE to authenticated using ((((key ~~ 'inc:%'::text) OR (key ~~ 'onsite:%'::text) OR (key ~~ 'err:%'::text) OR (key ~~ 'crmrsvp:%'::text)) AND (tenant_id = current_tenant_id()) AND ( SELECT can_write_incentives() AS can_write_incentives))) with check ((((key ~~ 'inc:%'::text) OR (key ~~ 'onsite:%'::text) OR (key ~~ 'err:%'::text) OR (key ~~ 'crmrsvp:%'::text)) AND (tenant_id = current_tenant_id()) AND ( SELECT can_write_incentives() AS can_write_incentives)));
create policy "scope: client keys" on public.admin_data as RESTRICTIVE for SELECT to authenticated using (((NOT ( SELECT app_is_client() AS app_is_client)) OR ((key <> ALL (ARRAY['users'::text, 'billing'::text, 'budgetTargets'::text, 'productivity'::text, 'incentiveSettings'::text])) AND (key !~~ 'inc:%'::text) AND (key !~~ 'onsite:%'::text) AND (key !~~ 'err:%'::text) AND (key !~~ 'crmrsvp:%'::text) AND ((key !~~ 'cf:%'::text) OR (split_part(key, ':'::text, 2) = (( SELECT app_me() AS app_me) ->> 'project'::text))))));
create policy "scope: crm rows delete" on public.admin_data as RESTRICTIVE for DELETE to authenticated using (((key !~~ 'crm:%'::text) OR ( SELECT app_is_super_admin() AS app_is_super_admin)));
create policy "scope: crm rows insert" on public.admin_data as RESTRICTIVE for INSERT to authenticated with check (((key !~~ 'crm:%'::text) OR (( SELECT app_crm_rank_base(crm_section(admin_data.key)) AS app_crm_rank) >= 2)));
create policy "scope: crm rows read" on public.admin_data as RESTRICTIVE for SELECT to authenticated using (((key !~~ 'crm:%'::text) OR (( SELECT app_crm_rank_base(crm_section(admin_data.key)) AS app_crm_rank) >= 1)));
create policy "scope: crm rows update" on public.admin_data as RESTRICTIVE for UPDATE to authenticated using (((key !~~ 'crm:%'::text) OR (( SELECT app_crm_rank_base(crm_section(admin_data.key)) AS app_crm_rank) >= 2))) with check (((key !~~ 'crm:%'::text) OR (( SELECT app_crm_rank_base(crm_section(admin_data.key)) AS app_crm_rank) >= 2)));
create policy "scope: staff rows delete" on public.admin_data as RESTRICTIVE for DELETE to authenticated using (((key !~~ 'staff:%'::text) OR ( SELECT app_is_super_admin() AS app_is_super_admin)));
create policy "scope: staff rows insert" on public.admin_data as RESTRICTIVE for INSERT to authenticated with check (((key !~~ 'staff:%'::text) OR (( SELECT app_staff_rank_base(staff_section(admin_data.key)) AS app_staff_rank) >= 2)));
create policy "scope: staff rows read" on public.admin_data as RESTRICTIVE for SELECT to authenticated using (((key !~~ 'staff:%'::text) OR (( SELECT app_staff_rank_base(staff_section(admin_data.key)) AS app_staff_rank) >= 1)));
create policy "scope: staff rows update" on public.admin_data as RESTRICTIVE for UPDATE to authenticated using (((key !~~ 'staff:%'::text) OR (( SELECT app_staff_rank_base(staff_section(admin_data.key)) AS app_staff_rank) >= 2))) with check (((key !~~ 'staff:%'::text) OR (( SELECT app_staff_rank_base(staff_section(admin_data.key)) AS app_staff_rank) >= 2)));
create policy "staff rows readable by staffing viewers" on public.admin_data as PERMISSIVE for SELECT to authenticated using (((key ~~ 'staff:%'::text) AND (tenant_id = current_tenant_id()) AND (( SELECT app_staff_rank_base(staff_section(admin_data.key)) AS app_staff_rank) >= 1)));
create policy "staff rows writable by staffing editors (insert)" on public.admin_data as PERMISSIVE for INSERT to authenticated with check (((key ~~ 'staff:%'::text) AND (tenant_id = current_tenant_id()) AND (( SELECT app_staff_rank_base(staff_section(admin_data.key)) AS app_staff_rank) >= 2)));
create policy "staff rows writable by staffing editors (update)" on public.admin_data as PERMISSIVE for UPDATE to authenticated using (((key ~~ 'staff:%'::text) AND (tenant_id = current_tenant_id()) AND (( SELECT app_staff_rank_base(staff_section(admin_data.key)) AS app_staff_rank) >= 2))) with check (((key ~~ 'staff:%'::text) AND (tenant_id = current_tenant_id()) AND (( SELECT app_staff_rank_base(staff_section(admin_data.key)) AS app_staff_rank) >= 2)));
create policy app_settings_tenant_isolated on public.app_settings as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy calendar_events_tenant_isolated on public.calendar_events as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: project rows" on public.calendar_events as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR ((NOT ( SELECT app_is_client() AS app_is_client)) AND (( SELECT app_me() AS app_me) IS NOT NULL) AND ((COALESCE(project, ''::text) = ANY (ARRAY[''::text, 'General'::text])) OR (project IN ( SELECT app_visible_project_names() AS app_visible_project_names))))));
create policy change_requests_tenant_isolated on public.change_requests as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: staff only" on public.change_requests as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR ((NOT ( SELECT app_is_client() AS app_is_client)) AND (( SELECT app_me() AS app_me) IS NOT NULL))));
create policy channel_messages_tenant_isolated on public.channel_messages as PERMISSIVE for ALL to public using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: project rows" on public.channel_messages as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR ((NOT ( SELECT app_is_client() AS app_is_client)) AND (((payload ->> 'projectId'::text) IN ( SELECT app_visible_project_ids() AS app_visible_project_ids)) OR ((payload ->> 'project'::text) IN ( SELECT app_visible_project_names() AS app_visible_project_names)) OR ((( SELECT app_me() AS app_me) IS NOT NULL) AND (((payload ->> 'projectId'::text) = ANY (ARRAY['__team__'::text, '__staffing__'::text, '__bd__'::text])) OR ((payload ->> 'projectId'::text) ~~ 'sc:%'::text)))))));
create policy channel_seen_tenant_isolated on public.channel_seen as PERMISSIVE for ALL to public using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: project rows" on public.channel_seen as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR (project_id IN ( SELECT app_visible_project_ids() AS app_visible_project_ids))));
create policy deliverables_tenant_isolated on public.deliverables as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: project rows" on public.deliverables as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR ((NOT ( SELECT app_is_client() AS app_is_client)) AND (project IN ( SELECT app_visible_project_names() AS app_visible_project_names)))));
create policy "own email prefs" on public.email_prefs as PERMISSIVE for ALL to authenticated using (((lower(user_email) = lower((auth.jwt() ->> 'email'::text))) AND (tenant_id = current_tenant_id()))) with check (((lower(user_email) = lower((auth.jwt() ->> 'email'::text))) AND (tenant_id = current_tenant_id())));
create policy id_counters_tenant_isolated on public.id_counters as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy invoices_tenant_isolated on public.invoices as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: project rows" on public.invoices as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR (project_id IN ( SELECT app_visible_project_ids() AS app_visible_project_ids))));
create policy issues_tenant_isolated on public.issues as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: project rows" on public.issues as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR ((NOT ( SELECT app_is_client() AS app_is_client)) AND (project IN ( SELECT app_visible_project_names() AS app_visible_project_names)))));
create policy library_docs_tenant_isolated on public.library_docs as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: staff only" on public.library_docs as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR ((NOT ( SELECT app_is_client() AS app_is_client)) AND (( SELECT app_me() AS app_me) IS NOT NULL))));
create policy login_logs_tenant_isolated on public.login_logs as PERMISSIVE for ALL to public using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "mkt accounts add" on public.mkt_accounts as PERMISSIVE for INSERT to authenticated with check (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('dashboard'::text) >= 3)));
create policy "mkt accounts change" on public.mkt_accounts as PERMISSIVE for UPDATE to authenticated using (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('dashboard'::text) >= 3))) with check (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('dashboard'::text) >= 3)));
create policy "mkt read" on public.mkt_accounts as PERMISSIVE for SELECT to authenticated using (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('dashboard'::text) >= 1)));
create policy "mkt read" on public.mkt_ads as PERMISSIVE for SELECT to authenticated using (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('ads'::text) >= 1)));
create policy "mkt read" on public.mkt_daily as PERMISSIVE for SELECT to authenticated using (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('dashboard'::text) >= 1)));
create policy "mkt read" on public.mkt_leads as PERMISSIVE for SELECT to authenticated using (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('leads'::text) >= 1)));
create policy "mkt read" on public.mkt_messages as PERMISSIVE for SELECT to authenticated using (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('inbox'::text) >= 1)));
create policy "mkt read" on public.mkt_posts as PERMISSIVE for SELECT to authenticated using (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('dashboard'::text) >= 1)));
create policy "mkt read" on public.mkt_schedule as PERMISSIVE for SELECT to authenticated using (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('calendar'::text) >= 1)));
create policy "mkt schedule add" on public.mkt_schedule as PERMISSIVE for INSERT to authenticated with check (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('calendar'::text) >= 2)));
create policy "mkt schedule change" on public.mkt_schedule as PERMISSIVE for UPDATE to authenticated using (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('calendar'::text) >= 2))) with check (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('calendar'::text) >= 2)));
create policy "mkt schedule remove" on public.mkt_schedule as PERMISSIVE for DELETE to authenticated using (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('calendar'::text) >= 2) AND (status <> ALL (ARRAY['publishing'::text, 'published'::text]))));
create policy "mkt read" on public.mkt_sync_log as PERMISSIVE for SELECT to authenticated using (((tenant_id = current_tenant_id()) AND app_mkt_brand(brand) AND (app_mkt_rank('dashboard'::text) >= 1)));
create policy monthly_plans_tenant_isolated on public.monthly_plans as PERMISSIVE for ALL to public using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: project rows" on public.monthly_plans as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR (project_id IN ( SELECT app_visible_project_ids() AS app_visible_project_ids))));
create policy notifications_tenant_isolated on public.notifications as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: project rows" on public.notifications as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR ((COALESCE((payload ->> 'audience'::text), ''::text) <> 'admins'::text) AND (((payload ->> 'projectId'::text) IN ( SELECT app_visible_project_ids() AS app_visible_project_ids)) OR (((payload ->> 'projectId'::text) IS NULL) AND ((payload ->> 'project'::text) IN ( SELECT app_visible_project_names() AS app_visible_project_names))) OR ((NOT ( SELECT app_is_client() AS app_is_client)) AND (( SELECT app_me() AS app_me) IS NOT NULL) AND (COALESCE((payload ->> 'projectId'::text), ''::text) = ''::text) AND (COALESCE((payload ->> 'project'::text), ''::text) = ANY (ARRAY[''::text, 'General'::text])))))));
create policy chat_files_delete_own_tenant on storage.objects as PERMISSIVE for DELETE to public using (((bucket_id = 'chat-files'::text) AND ((storage.foldername(name))[1] = current_tenant_id())));
create policy chat_files_insert_own_tenant on storage.objects as PERMISSIVE for INSERT to public with check (((bucket_id = 'chat-files'::text) AND ((storage.foldername(name))[1] = current_tenant_id())));
create policy chat_files_select_own_tenant on storage.objects as PERMISSIVE for SELECT to public using (((bucket_id = 'chat-files'::text) AND ((storage.foldername(name))[1] = current_tenant_id())));
create policy library_docs_delete_own_tenant on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'library-docs'::text) AND ((storage.foldername(name))[1] = current_tenant_id())));
create policy library_docs_insert_own_tenant on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'library-docs'::text) AND ((storage.foldername(name))[1] = current_tenant_id())));
create policy library_docs_select_own_tenant on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'library-docs'::text) AND ((storage.foldername(name))[1] = current_tenant_id())));
create policy "mkt media upload" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'mkt-media'::text) AND (app_mkt_rank('calendar'::text) >= 2)));
create policy phase_docs_delete_own_tenant on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'phase-docs'::text) AND ((storage.foldername(name))[1] = current_tenant_id())));
create policy phase_docs_insert_own_tenant on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'phase-docs'::text) AND ((storage.foldername(name))[1] = current_tenant_id())));
create policy phase_docs_select_own_tenant on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'phase-docs'::text) AND ((storage.foldername(name))[1] = current_tenant_id())));
create policy risk_docs_delete_own_tenant on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'risk-docs'::text) AND ((storage.foldername(name))[1] = current_tenant_id())));
create policy risk_docs_insert_own_tenant on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'risk-docs'::text) AND ((storage.foldername(name))[1] = current_tenant_id())));
create policy risk_docs_select_own_tenant on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'risk-docs'::text) AND ((storage.foldername(name))[1] = current_tenant_id())));
create policy "scope: client file access" on storage.objects as RESTRICTIVE for SELECT to authenticated using (((NOT ( SELECT app_is_client() AS app_is_client)) OR ((bucket_id = 'phase-docs'::text) AND client_can_read_phase_doc(name))));
create policy "scope: crm files" on storage.objects as RESTRICTIVE for SELECT to authenticated using (((bucket_id <> 'library-docs'::text) OR (name !~~ '%/crm-%'::text) OR (GREATEST(( SELECT app_crm_rank_base('proposals'::text) AS app_crm_rank), ( SELECT app_crm_rank_base('mous'::text) AS app_crm_rank)) >= 1)));
create policy "scope: staff files" on storage.objects as RESTRICTIVE for SELECT to authenticated using (((bucket_id <> 'library-docs'::text) OR (name !~~ '%/staff-%'::text) OR (GREATEST(( SELECT app_staff_rank('clients'::text) AS app_staff_rank), ( SELECT app_staff_rank('onboarding'::text) AS app_staff_rank)) >= 1) OR (name = ( SELECT ((x.value -> 'agreement'::text) ->> 'path'::text)
   FROM jsonb_array_elements(app_staff_rows_own()) x(value)
 LIMIT 1))));
create policy phase_trees_tenant_isolated on public.phase_trees as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: project rows" on public.phase_trees as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR (project_id IN ( SELECT app_visible_project_ids() AS app_visible_project_ids))));
create policy platform_users_self_or_superadmin_select on public.platform_users as PERMISSIVE for SELECT to authenticated using (((email = lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text))) OR is_platform_superadmin()));
create policy platform_users_superadmin_write on public.platform_users as PERMISSIVE for ALL to authenticated using (is_platform_superadmin()) with check (is_platform_superadmin());
create policy projects_tenant_isolated on public.projects as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: project rows" on public.projects as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR (id IN ( SELECT app_visible_project_ids() AS app_visible_project_ids))));
create policy "own push subscriptions" on public.push_subscriptions as PERMISSIVE for ALL to authenticated using (((lower(user_email) = lower((auth.jwt() ->> 'email'::text))) AND (tenant_id = current_tenant_id()))) with check (((lower(user_email) = lower((auth.jwt() ->> 'email'::text))) AND (tenant_id = current_tenant_id())));
create policy risks_tenant_isolated on public.risks as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy "scope: project rows" on public.risks as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR ((NOT ( SELECT app_is_client() AS app_is_client)) AND (project IN ( SELECT app_visible_project_names() AS app_visible_project_names)))));
create policy "scope: staff only" on public.team as RESTRICTIVE for SELECT to authenticated using ((( SELECT app_bootstrap() AS app_bootstrap) OR ( SELECT app_is_admin() AS app_is_admin) OR ((NOT ( SELECT app_is_client() AS app_is_client)) AND (( SELECT app_me() AS app_me) IS NOT NULL))));
create policy team_tenant_isolated on public.team as PERMISSIVE for ALL to authenticated using (((tenant_id = current_tenant_id()) OR is_platform_superadmin())) with check (((tenant_id = current_tenant_id()) OR is_platform_superadmin()));
create policy tenants_self_select on public.tenants as PERMISSIVE for SELECT to authenticated using ((id = current_tenant_id()));
create policy tenants_superadmin_all on public.tenants as PERMISSIVE for ALL to authenticated using (is_platform_superadmin()) with check (is_platform_superadmin());

-- ===== Function permissions =====

revoke all on function app_bootstrap() from public, anon, authenticated;
grant execute on function app_bootstrap() to authenticated;
grant execute on function app_bootstrap() to service_role;
revoke all on function app_can_view_crm() from public, anon, authenticated;
grant execute on function app_can_view_crm() to authenticated;
grant execute on function app_can_view_crm() to service_role;
revoke all on function app_crm_rank(text) from public, anon, authenticated;
grant execute on function app_crm_rank(text) to authenticated;
grant execute on function app_crm_rank(text) to service_role;
revoke all on function app_crm_rank_base(text) from public, anon, authenticated;
grant execute on function app_crm_rank_base(text) to authenticated;
grant execute on function app_crm_rank_base(text) to service_role;
revoke all on function app_in_dept(text) from public, anon, authenticated;
grant execute on function app_in_dept(text) to authenticated;
grant execute on function app_in_dept(text) to service_role;
revoke all on function app_is_admin() from public, anon, authenticated;
grant execute on function app_is_admin() to authenticated;
grant execute on function app_is_admin() to service_role;
revoke all on function app_is_client() from public, anon, authenticated;
grant execute on function app_is_client() to authenticated;
grant execute on function app_is_client() to service_role;
revoke all on function app_is_super_admin() from public, anon, authenticated;
grant execute on function app_is_super_admin() to authenticated;
grant execute on function app_is_super_admin() to service_role;
revoke all on function app_me() from public, anon, authenticated;
grant execute on function app_me() to authenticated;
grant execute on function app_me() to service_role;
revoke all on function app_mkt_brand(text) from public, anon, authenticated;
grant execute on function app_mkt_brand(text) to authenticated;
grant execute on function app_mkt_brand(text) to service_role;
revoke all on function app_mkt_rank(text) from public, anon, authenticated;
grant execute on function app_mkt_rank(text) to authenticated;
grant execute on function app_mkt_rank(text) to service_role;
revoke all on function app_my_level() from public, anon, authenticated;
grant execute on function app_my_level() to authenticated;
grant execute on function app_my_level() to service_role;
revoke all on function app_pick(jsonb,text[]) from public, anon, authenticated;
grant execute on function app_pick(jsonb,text[]) to public;
grant execute on function app_pick(jsonb,text[]) to anon;
grant execute on function app_pick(jsonb,text[]) to authenticated;
grant execute on function app_pick(jsonb,text[]) to service_role;
revoke all on function app_portal_client() from public, anon, authenticated;
grant execute on function app_portal_client() to authenticated;
grant execute on function app_portal_client() to service_role;
revoke all on function app_staff_any() from public, anon, authenticated;
grant execute on function app_staff_any() to authenticated;
grant execute on function app_staff_any() to service_role;
revoke all on function app_staff_rank(text) from public, anon, authenticated;
grant execute on function app_staff_rank(text) to authenticated;
grant execute on function app_staff_rank(text) to service_role;
revoke all on function app_staff_rank_base(text) from public, anon, authenticated;
grant execute on function app_staff_rank_base(text) to authenticated;
grant execute on function app_staff_rank_base(text) to service_role;
revoke all on function app_staff_rows(text) from public, anon, authenticated;
grant execute on function app_staff_rows(text) to service_role;
revoke all on function app_staff_rows_own() from public, anon, authenticated;
grant execute on function app_staff_rows_own() to authenticated;
grant execute on function app_staff_rows_own() to service_role;
revoke all on function app_ticket_approver() from public, anon, authenticated;
grant execute on function app_ticket_approver() to authenticated;
grant execute on function app_ticket_approver() to service_role;
revoke all on function app_ticket_public(jsonb) from public, anon, authenticated;
grant execute on function app_ticket_public(jsonb) to public;
grant execute on function app_ticket_public(jsonb) to anon;
grant execute on function app_ticket_public(jsonb) to authenticated;
grant execute on function app_ticket_public(jsonb) to service_role;
revoke all on function app_ticket_resolver() from public, anon, authenticated;
grant execute on function app_ticket_resolver() to authenticated;
grant execute on function app_ticket_resolver() to service_role;
revoke all on function app_ticket_state(jsonb) from public, anon, authenticated;
grant execute on function app_ticket_state(jsonb) to public;
grant execute on function app_ticket_state(jsonb) to anon;
grant execute on function app_ticket_state(jsonb) to authenticated;
grant execute on function app_ticket_state(jsonb) to service_role;
revoke all on function app_today() from public, anon, authenticated;
grant execute on function app_today() to public;
grant execute on function app_today() to anon;
grant execute on function app_today() to authenticated;
grant execute on function app_today() to service_role;
revoke all on function app_visible_project_ids() from public, anon, authenticated;
grant execute on function app_visible_project_ids() to authenticated;
grant execute on function app_visible_project_ids() to service_role;
revoke all on function app_visible_project_names() from public, anon, authenticated;
grant execute on function app_visible_project_names() to authenticated;
grant execute on function app_visible_project_names() to service_role;
revoke all on function can_write_feedback() from public, anon, authenticated;
grant execute on function can_write_feedback() to authenticated;
grant execute on function can_write_feedback() to service_role;
revoke all on function can_write_incentives() from public, anon, authenticated;
grant execute on function can_write_incentives() to authenticated;
grant execute on function can_write_incentives() to service_role;
revoke all on function client_can_read_phase_doc(text) from public, anon, authenticated;
grant execute on function client_can_read_phase_doc(text) to authenticated;
grant execute on function client_can_read_phase_doc(text) to service_role;
revoke all on function client_visible_users() from public, anon, authenticated;
grant execute on function client_visible_users() to authenticated;
grant execute on function client_visible_users() to service_role;
revoke all on function crm_section(text) from public, anon, authenticated;
grant execute on function crm_section(text) to public;
grant execute on function crm_section(text) to anon;
grant execute on function crm_section(text) to authenticated;
grant execute on function crm_section(text) to service_role;
revoke all on function current_tenant_id() from public, anon, authenticated;
grant execute on function current_tenant_id() to authenticated;
grant execute on function current_tenant_id() to service_role;
revoke all on function generate_monthly_invoices() from public, anon, authenticated;
grant execute on function generate_monthly_invoices() to service_role;
revoke all on function has_capability(text,text) from public, anon, authenticated;
grant execute on function has_capability(text,text) to authenticated;
grant execute on function has_capability(text,text) to service_role;
revoke all on function is_platform_superadmin() from public, anon, authenticated;
grant execute on function is_platform_superadmin() to authenticated;
grant execute on function is_platform_superadmin() to service_role;
revoke all on function mkt_push_lead(uuid) from public, anon, authenticated;
grant execute on function mkt_push_lead(uuid) to service_role;
revoke all on function mkt_schedule_guard() from public, anon, authenticated;
grant execute on function mkt_schedule_guard() to public;
grant execute on function mkt_schedule_guard() to anon;
grant execute on function mkt_schedule_guard() to authenticated;
grant execute on function mkt_schedule_guard() to service_role;
revoke all on function next_seq_id(text) from public, anon, authenticated;
grant execute on function next_seq_id(text) to authenticated;
grant execute on function next_seq_id(text) to service_role;
revoke all on function self_provision_signup(text,text,text,text) from public, anon, authenticated;
grant execute on function self_provision_signup(text,text,text,text) to public;
grant execute on function self_provision_signup(text,text,text,text) to authenticated;
grant execute on function self_provision_signup(text,text,text,text) to service_role;
revoke all on function staff_portal_data(text) from public, anon, authenticated;
grant execute on function staff_portal_data(text) to authenticated;
grant execute on function staff_portal_data(text) to service_role;
revoke all on function staff_section(text) from public, anon, authenticated;
grant execute on function staff_section(text) to public;
grant execute on function staff_section(text) to anon;
grant execute on function staff_section(text) to authenticated;
grant execute on function staff_section(text) to service_role;
revoke all on function staff_ticket_action(text,text,jsonb) from public, anon, authenticated;
grant execute on function staff_ticket_action(text,text,jsonb) to authenticated;
grant execute on function staff_ticket_action(text,text,jsonb) to service_role;
revoke all on function staff_tickets_list() from public, anon, authenticated;
grant execute on function staff_tickets_list() to authenticated;
grant execute on function staff_tickets_list() to service_role;

-- ===== File storage buckets =====

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('chat-files', 'chat-files', 'f', NULL, NULL) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('library-docs', 'library-docs', 'f', NULL, NULL) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('mkt-media', 'mkt-media', 't', NULL, NULL) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('phase-docs', 'phase-docs', 'f', NULL, NULL) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('risk-docs', 'risk-docs', 'f', NULL, NULL) on conflict (id) do nothing;

-- ===== Live updates =====

alter publication supabase_realtime add table public.activity_logs;
alter publication supabase_realtime add table public.admin_data;
alter publication supabase_realtime add table public.app_settings;
alter publication supabase_realtime add table public.calendar_events;
alter publication supabase_realtime add table public.change_requests;
alter publication supabase_realtime add table public.channel_messages;
alter publication supabase_realtime add table public.channel_seen;
alter publication supabase_realtime add table public.deliverables;
alter publication supabase_realtime add table public.invoices;
alter publication supabase_realtime add table public.issues;
alter publication supabase_realtime add table public.library_docs;
alter publication supabase_realtime add table public.login_logs;
alter publication supabase_realtime add table public.monthly_plans;
alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.phase_trees;
alter publication supabase_realtime add table public.projects;
alter publication supabase_realtime add table public.risks;
alter publication supabase_realtime add table public.team;

-- ===== Scheduled jobs =====

select cron.schedule('generate-monthly-invoices-daily', '10 0 * * *', 'select public.generate_monthly_invoices();');

-- ===== Write rules added 2026-12-30 (migrations/20261230c_write_guards_stage_a.sql) =====
create or replace function public.app_active() returns boolean language sql stable security definer set search_path to 'public'
as $$ select public.is_platform_superadmin() or public.app_bootstrap() or public.app_me() is not null $$;
create or replace function public.app_staff() returns boolean language sql stable security definer set search_path to 'public'
as $$ select public.app_active() and not public.app_is_client() $$;


do $do$
declare
  s text := '(select public.app_staff())'; a text := '(select public.app_active())';
  own text := s||' or ('||a||' and project_id = (select public.app_me()->>''project''))';
  mine text := a||' and lower(user_email) = lower((select auth.jwt()->>''email''))';
  r record;
begin
  for r in
    select t, s as i, s as u, s as d from unnest(array['projects','invoices','monthly_plans','risks','deliverables','change_requests','calendar_events','library_docs','team','app_settings','channel_messages','channel_seen']) t
    union all select 'phase_trees', own, own, s
    union all select 'issues', s||' or ('||a||' and project in (select public.app_visible_project_names()))', s, s
    union all select 'notifications', a, s, s
    union all select 'activity_logs', mine, 'false', 'false'
    union all select 'login_logs', mine, 'false', 'false'
    union all select 'id_counters', 'false', 'false', 'false'
  loop
    execute format('create policy "write guard: insert" on public.%I as restrictive for insert to authenticated with check (%s)', r.t, r.i);
    execute format('create policy "write guard: update" on public.%I as restrictive for update to authenticated using (%s) with check (%s)', r.t, r.u, r.u);
    execute format('create policy "write guard: delete" on public.%I as restrictive for delete to authenticated using (%s)', r.t, r.d);
  end loop;
end $do$;

-- Role guards stage B: per-role write rules (applied live 2026-12-30)
do $do$
declare
  adm text := '(select public.app_is_admin())';
  cap text := '(select public.has_capability(%L,''Edit''))';
  onp text := '('||'(select public.app_is_admin()) or project_id in (select public.app_visible_project_ids()))';
  pm text; fin text; ph text; mp text; r record;
begin
  pm  := format(cap,'Project Master')||' or (select public.app_crm_rank_base(''opps'')) >= 2';
  fin := format(cap,'Financials & Billing');
  ph  := '(select public.app_is_client()) or ('||format(cap,'Phase Management')||' and '||onp||')';
  mp  := '(select public.app_is_admin()) or ('||format(cap,'Monthly Plan')||' and '||onp||')';
  for r in
    select * from (values
      ('projects', pm, pm, '(select public.app_is_super_admin()) or (select public.app_crm_rank_base(''opps'')) >= 3'),
      ('invoices', fin, fin, fin),
      ('phase_trees', ph, ph, adm),
      ('monthly_plans', mp, mp, adm),
      ('deliverables', format(cap,'Deliverables'), format(cap,'Deliverables'), adm),
      ('risks', null, null, adm),
      ('issues', null, null, adm),
      ('change_requests', null, null, adm),
      ('library_docs', null, null, adm),
      ('team', format(cap,'Team Management'), format(cap,'Team Management'), format(cap,'Team Management')),
      ('app_settings', format(cap,'Administration')||' or '||format(cap,'Project Master'), format(cap,'Administration')||' or '||format(cap,'Project Master'), format(cap,'Administration'))
    ) v(t,i,u,d)
  loop
    if r.i is not null then execute format('create policy "role guard: insert" on public.%I as restrictive for insert to authenticated with check (%s)', r.t, r.i); end if;
    if r.u is not null then execute format('create policy "role guard: update" on public.%I as restrictive for update to authenticated using (%s) with check (%s)', r.t, r.u, r.u); end if;
    execute format('create policy "role guard: delete" on public.%I as restrictive for delete to authenticated using (%s)', r.t, r.d);
  end loop;
end $do$;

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

-- Fix 4, step 2 (leads): Marketing writes straight to crm_leads, and the old list becomes a read-only backup.
create or replace function public.mkt_push_lead(p_id uuid) returns text
language plpgsql security definer set search_path to 'public' as $function$
declare l public.mkt_leads; digits text; found_ text; new_id text;
begin
  select * into l from public.mkt_leads where id = p_id for update;
  if l.id is null or l.crm_lead_id is not null then return l.crm_lead_id; end if;
  perform pg_advisory_xact_lock(hashtext('crm_leads:' || l.tenant_id));
  digits := right(regexp_replace(coalesce(l.phone,''), '[^0-9]', '', 'g'), 10);
  if length(digits) >= 8 then
    select id into found_ from public.crm_leads where tenant_id = l.tenant_id
      and right(regexp_replace(coalesce(data->>'phone',''), '[^0-9]', '', 'g'), 10) = digits order by seq limit 1;
  end if;
  if found_ is null then
    new_id := 'LD-M-' || substr(replace(l.id::text,'-',''), 1, 10);
    insert into public.crm_leads (tenant_id, id, data) values (l.tenant_id, new_id, jsonb_build_object(
      'id', new_id, 'createdAt', to_char(l.received_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'),
      'name', coalesce(nullif(l.details->>'company',''), nullif(l.name,''), l.phone, 'Marketing enquiry'), 'contactName', coalesce(l.name,''),
      'phone', coalesce(l.phone,''), 'email', coalesce(l.email,''), 'stage', 'New', 'owner', '',
      'source', case l.source when 'whatsapp' then 'WhatsApp' else 'Meta ad' end,
      'notes', 'From ' || upper(l.brand) || ' marketing (' || case l.source when 'whatsapp' then 'WhatsApp message' else 'ad form' end || ')'));
  end if;
  update public.mkt_leads set crm_lead_id = coalesce(found_, new_id) where id = p_id;
  return coalesce(found_, new_id);
end $function$;

drop trigger crm_leads_mirror on public.admin_data;
drop function public.crm_leads_mirror();

-- A tab still running the old app gets "A change was not saved" with a Reload button.
create or replace function public.crm_leads_old_list_locked() returns trigger language plpgsql as $$
begin
  raise exception 'permission denied: CRM leads moved, reload the page' using errcode = '42501';
end $$;
revoke all on function public.crm_leads_old_list_locked() from public, anon, authenticated;
create trigger crm_leads_old_list_locked before insert or update on public.admin_data
  for each row when (new.key = 'crm:leads') execute function public.crm_leads_old_list_locked();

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

-- Fix 4, step 4: the other old CRM lists become read-only backups (same as crm:leads).
drop trigger crm_list_mirror on public.admin_data;
drop function public.crm_list_mirror();

-- A tab still running the old app gets "A change was not saved" with a Reload button.
create or replace function public.crm_leads_old_list_locked() returns trigger language plpgsql as $$
begin
  raise exception 'permission denied: CRM records moved, reload the page' using errcode = '42501';
end $$;
drop trigger crm_leads_old_list_locked on public.admin_data;
create trigger crm_old_lists_locked before insert or update on public.admin_data
  for each row when (new.key in ('crm:leads','crm:opps','crm:contacts','crm:clients','crm:proposals','crm:mous','crm:events'))
  execute function public.crm_leads_old_list_locked();

-- from 20261230i_staff_rows.sql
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


-- The Client Portal, ticket actions and the agreement-file rule all read staffing lists through this one function.
create or replace function public.app_staff_rows(k text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(data order by seq), '[]'::jsonb) from public.staff_rows
  where list = k and tenant_id = public.current_tenant_id()::text
$$;

-- from 20261230j_staff_lists_lock_old.sql
drop trigger if exists staff_list_mirror on public.admin_data;
drop function if exists public.staff_list_mirror();
-- A tab still running the old app gets "A change was not saved" with a Reload button.
create function public.staff_old_list_locked() returns trigger language plpgsql as $$
begin
  raise exception 'permission denied: Staffing records moved, reload the page' using errcode = '42501';
end $$;
create trigger staff_old_lists_locked before insert or update on public.admin_data
  for each row when (new.key in ('staff:clients','staff:onboarding','staff:openings','staff:moves','staff:visits',
    'staff:visitplans','staff:payrolls','staff:invoices','staff:receipts','staff:reports','staff:worklog'))
  execute function public.staff_old_list_locked();

-- Payment receipt and file rules. Applied to the live database on 2026-12-30.
-- Receipts: only people with "Financials & Billing" edit rights can add, change or remove them, and only a
-- Super Admin can reopen or remove a confirmed one.
-- Files: client, suspended and unknown logins cannot upload or delete; each area needs the matching right.
-- Undo: drop the two "receipts guard" triggers and the "file guard: ..." policies on storage.objects.

create or replace function public.guard_payment_receipts() returns trigger language plpgsql set search_path to 'public' as $fn$
declare
  v_old jsonb := case when tg_op = 'UPDATE' then coalesce(old.payment_receipts, '[]'::jsonb) else '[]'::jsonb end;
  v_new jsonb := coalesce(new.payment_receipts, '[]'::jsonb);
begin
  -- server jobs are not affected
  if current_user <> 'authenticated' then return new; end if;
  if v_old = v_new then return new; end if;
  if public.is_platform_superadmin() or public.app_bootstrap() then return new; end if;
  if not public.has_capability('Financials & Billing', 'Edit') then
    raise exception 'permission denied: only Financials & Billing editors can change payment receipts' using errcode = '42501';
  end if;
  if not public.app_is_super_admin() and jsonb_typeof(v_old) = 'array' and exists (
       select 1 from jsonb_array_elements(v_old) o
       where coalesce(o->>'confirmedAt', '') <> ''
         and not (case when jsonb_typeof(v_new) = 'array' then v_new else '[]'::jsonb end) @> jsonb_build_array(o)) then
    raise exception 'permission denied: only a Super Admin can change a confirmed receipt' using errcode = '42501';
  end if;
  return new;
end $fn$;

-- after insert (not before): the app saves with "insert or update", and only a really new row is checked here
drop trigger if exists "receipts guard: insert" on public.projects;
create trigger "receipts guard: insert" after insert on public.projects for each row execute function public.guard_payment_receipts();
drop trigger if exists "receipts guard: update" on public.projects;
create trigger "receipts guard: update" before update on public.projects for each row execute function public.guard_payment_receipts();

-- who may add a file to each area
create or replace function public.app_can_upload_file(p_bucket text, p_name text) returns boolean
language sql stable set search_path to 'public' as $fn$
  select case
    when p_bucket not in ('library-docs', 'phase-docs', 'risk-docs', 'chat-files') then true
    when not public.app_staff() then false
    when p_bucket = 'phase-docs' then public.has_capability('Phase Management', 'Edit')
    when p_bucket = 'library-docs' and p_name like '%/crm-%' then
      exists (select 1 from unnest(array['leads','opps','contacts','clients','proposals','mous','calendar']) s where public.app_crm_rank_base(s) >= 2)
    when p_bucket = 'library-docs' and p_name like '%/staff-%' then
      exists (select 1 from unnest(array['clients','onboarding','hiring','deployment','visits','payrolls','billing','report']) s where public.app_staff_rank_base(s) >= 2)
    when p_bucket = 'library-docs' then public.has_capability('Documents', 'Edit')
    else true
  end
$fn$;

-- who may delete a file (no screen deletes chat, CRM or staffing files, so only an Admin can)
create or replace function public.app_can_delete_file(p_bucket text) returns boolean
language sql stable set search_path to 'public' as $fn$
  select case
    when p_bucket not in ('library-docs', 'phase-docs', 'risk-docs', 'chat-files') then true
    when not public.app_staff() then false
    when p_bucket = 'phase-docs' then public.has_capability('Phase Management', 'Edit')
    when p_bucket = 'risk-docs' then true
    else public.app_is_admin() or public.app_is_super_admin() or public.is_platform_superadmin()
  end
$fn$;

drop policy if exists "file guard: upload" on storage.objects;
create policy "file guard: upload" on storage.objects as restrictive for insert to authenticated
  with check (public.app_can_upload_file(bucket_id, name));
drop policy if exists "file guard: delete" on storage.objects;
create policy "file guard: delete" on storage.objects as restrictive for delete to authenticated
  using (public.app_can_delete_file(bucket_id));

-- Monthly Fee and Direct Cost rules (applied to the live database on 2026-12-30): only "Financials & Billing" editors can change them. The one other
-- case the app needs: someone who can edit CRM opportunities creates a project from a won deal, with its fee.
-- Undo: drop the two "money guard" triggers on public.projects.

create or replace function public.guard_project_money() returns trigger language plpgsql set search_path to 'public' as $fn$
declare
  v_fee boolean;
  v_cost boolean;
begin
  -- server jobs are not affected
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'UPDATE' then
    v_fee := coalesce(new.monthly_fee, 0) <> coalesce(old.monthly_fee, 0);
    v_cost := coalesce(new.direct_cost, 0) <> coalesce(old.direct_cost, 0);
  else
    v_fee := coalesce(new.monthly_fee, 0) <> 0;
    v_cost := coalesce(new.direct_cost, 0) <> 0;
  end if;
  if not (v_fee or v_cost) then return new; end if;
  if public.is_platform_superadmin() or public.app_bootstrap() or public.has_capability('Financials & Billing', 'Edit') then return new; end if;
  -- CRM handoff: a brand new project may carry the agreed fee, never a direct cost
  if tg_op = 'INSERT' and not v_cost and public.app_crm_rank_base('opps') >= 2 then return new; end if;
  raise exception 'permission denied: only Financials & Billing editors can change the monthly fee or direct cost' using errcode = '42501';
end $fn$;

-- after insert (not before): the app saves with "insert or update", and only a really new row is checked here
drop trigger if exists "money guard: insert" on public.projects;
create trigger "money guard: insert" after insert on public.projects for each row execute function public.guard_project_money();
drop trigger if exists "money guard: update" on public.projects;
create trigger "money guard: update" before update on public.projects for each row execute function public.guard_project_money();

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

-- A client login's own project, with only the fields its screens use: no fee, direct cost, margin, receipts,
-- billing, internal requests or risk. Apply before the app change that calls it.
create or replace function public.client_projects() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'tenant_id', p.tenant_id, 'name', p.name, 'client', p.client, 'category', p.category, 'industry', p.industry,
      'no_of_sbu', p.no_of_sbu, 'consulting_category', p.consulting_category, 'engagement', p.engagement,
      'start_date', p.start_date, 'end_date', p.end_date, 'strategic_lead', p.strategic_lead, 'project_head', p.project_head,
      'pm', p.pm, 'associate', p.associate, 'team', p.team, 'guests', p.guests, 'clients', p.clients,
      'client_location', p.client_location, 'client_website', p.client_website, 'client_software', p.client_software,
      'status', p.status, 'priority', p.priority, 'completion', p.completion, 'confirmed', p.confirmed, 'extension', p.extension,
      'visits_month', p.visits_month, 'visits_total', p.visits_total, 'created_at', p.created_at, 'updated_at', p.updated_at
    ) order by p.created_at, p.id), '[]'::jsonb)
  from public.projects p
  where public.app_is_client() and p.tenant_id::text = public.current_tenant_id()::text
    and p.id::text in (select public.app_visible_project_ids())
$$;
revoke all on function public.client_projects() from public, anon;
grant execute on function public.client_projects() to authenticated;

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

-- User records never hold a password (sign-in is handled by Supabase Auth). Older records still did:
-- strip it on every write, so an out-of-date open tab cannot put it back, then clear what is stored.
create or replace function public.strip_user_passwords() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if new.key = 'users' and jsonb_typeof(new.value) = 'array' then
    new.value := coalesce((select jsonb_agg(case when jsonb_typeof(u) = 'object' then u - 'password' else u end order by i)
                           from jsonb_array_elements(new.value) with ordinality x(u, i)), '[]'::jsonb);
  end if;
  return new;
end $$;
drop trigger if exists "strip passwords" on public.admin_data;
create trigger "strip passwords" before insert or update on public.admin_data
  for each row execute function public.strip_user_passwords();
update public.admin_data set value = value
 where key = 'users' and jsonb_typeof(value) = 'array'
   and exists (select 1 from jsonb_array_elements(value) u where u ? 'password');
