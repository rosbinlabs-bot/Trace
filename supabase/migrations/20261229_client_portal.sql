-- Staffing Client Portal and Client Tickets (2026-12-29). Run ONCE in the Supabase SQL editor, after 20261215g_department_gate.sql. Safe to run again.
--
-- A staffing client's login is a normal Client account whose user record carries 'staffClient' (the staffing client id).
-- It still cannot read any Staffing row. Everything it sees comes through the functions below, which pick out only that
-- company's records and only the fields meant for the client (no margin, payroll cost, fee earned, staff notes or names on logs).
-- Tickets live in their own table. Nobody writes to it directly: every step goes through staff_ticket_action, which checks
-- who may do it (In-charge / Operations Manager resolve, L1 approves, the client confirms or reopens).

create table if not exists public.staff_tickets (
  tenant_id text not null, id text not null, client_id text not null, data jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (tenant_id, id)
);
alter table public.staff_tickets enable row level security;
revoke all on public.staff_tickets from anon, authenticated;

-- ---------- helpers ----------
create or replace function public.app_portal_client() returns text
language sql stable security definer set search_path = public as $$
  select case when coalesce(me.u->>'type','') = 'Client' then nullif(me.u->>'staffClient','') end from (select public.app_me() u) me;
$$;

-- Any right on any Staffing page (0 none .. 3 full). Always 0 for clients.
create or replace function public.app_staff_any() returns int
language sql stable security definer set search_path = public as $$
  select greatest(public.app_staff_rank('clients'), public.app_staff_rank('onboarding'), public.app_staff_rank('hiring'),
    public.app_staff_rank('deployment'), public.app_staff_rank('visits'), public.app_staff_rank('payrolls'),
    public.app_staff_rank('billing'), public.app_staff_rank('report'));
$$;

-- Staffing In-charge or Operations Manager (role L3 / L2), or Super Admin: may give a resolution.
create or replace function public.app_ticket_resolver() returns boolean
language sql stable security definer set search_path = public as $$
  with me as (select public.app_me() u, public.app_my_level() lvl),
  cfg as (select d.value v from public.admin_data d where d.key = 'staffAccess' and d.tenant_id::text = public.current_tenant_id()::text limit 1),
  des as (select lower(trim(coalesce(me.u->>'designation',''))) d from me)
  select public.app_is_super_admin() or (public.app_staff_any() >= 1 and (
       (select d from des) in ('operations manager','staffing in-charge')
    or exists (select 1 from cfg, me, des, jsonb_array_elements(case when jsonb_typeof(cfg.v->'rules') = 'array' then cfg.v->'rules' else '[]'::jsonb end) r
               where r->>'role' in ('L2','L3') and ((r->>'kind' = 'designation' and lower(trim(r->>'name')) = des.d) or (r->>'kind' = 'level' and r->>'name' = me.lvl)))));
$$;

create or replace function public.app_ticket_approver() returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_is_super_admin() or (public.app_staff_any() >= 1 and public.app_my_level() = 'L1');
$$;

create or replace function public.app_staff_rows(k text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select case when jsonb_typeof(a.value) = 'array' then a.value end from public.admin_data a
    where a.key = k and a.tenant_id::text = public.current_tenant_id()::text limit 1), '[]'::jsonb);
$$;

create or replace function public.app_pick(j jsonb, keys text[]) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, j->k) filter (where j ? k), '{}'::jsonb) from unnest(keys) k;
$$;

create or replace function public.app_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date; $$;

-- A resolution the client has not answered for 7 days counts as closed.
create or replace function public.app_ticket_state(d jsonb) returns text
language sql stable as $$
  select case when d->>'status' = 'Awaiting client' and public.app_today() - (d->'approval'->>'on')::date > 7 then 'Closed' else d->>'status' end;
$$;

-- What the client may see of a ticket: no internal notes, no unapproved resolution, no staff emails.
create or replace function public.app_ticket_public(d jsonb) returns jsonb
language sql stable as $$
  select (d - 'resolution' - 'approval' - 'thread' - 'history' - 'assignee')
    || jsonb_build_object(
      'status', public.app_ticket_state(d),
      'assignee', case when d->'assignee'->>'name' is null then null else jsonb_build_object('name', d->'assignee'->>'name') end,
      'resolution', case when d->'approval'->>'on' is not null then public.app_pick(d->'resolution', array['text','by','on']) end,
      'approval', case when d->'approval'->>'on' is not null then public.app_pick(d->'approval', array['on']) end,
      'thread', coalesce((select jsonb_agg(public.app_pick(x, array['at','by','side','text']) order by n) from jsonb_array_elements(coalesce(d->'thread','[]'::jsonb)) with ordinality t(x,n) where not coalesce((x->>'internal')::boolean,false)), '[]'::jsonb),
      'history', coalesce((select jsonb_agg(public.app_pick(x, array['at','side','action','note']) order by n) from jsonb_array_elements(coalesce(d->'history','[]'::jsonb)) with ordinality t(x,n) where not coalesce((x->>'internal')::boolean,false)), '[]'::jsonb));
$$;

-- The signed-in client's own company row (empty for everyone else).
create or replace function public.app_staff_rows_own() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(public.app_staff_rows('staff:clients')) x where x->>'id' = public.app_portal_client();
$$;
revoke execute on function public.app_staff_rows_own() from public, anon;
grant execute on function public.app_staff_rows_own() to authenticated;

-- ---------- what the portal shows ----------
create or replace function public.staff_portal_data(p_client text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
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
end $$;

-- ---------- tickets ----------
create or replace function public.staff_tickets_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select case
    when public.app_portal_client() is not null then coalesce((select jsonb_agg(public.app_ticket_public(t.data) order by t.created_at desc) from public.staff_tickets t
        where t.tenant_id = public.current_tenant_id()::text and t.client_id = public.app_portal_client()), '[]'::jsonb)
    when coalesce(public.app_me()->>'type','') <> 'Client' and public.app_me() is not null and public.app_staff_any() >= 1 then coalesce((select jsonb_agg(t.data || jsonb_build_object('status', public.app_ticket_state(t.data)) order by t.created_at desc) from public.staff_tickets t
        where t.tenant_id = public.current_tenant_id()::text), '[]'::jsonb)
    else '[]'::jsonb end;
$$;

create or replace function public.staff_ticket_action(p_action text, p_id text default null, p_data jsonb default '{}'::jsonb) returns text
language plpgsql security definer set search_path = public as $$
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
    if not cl and not public.app_is_super_admin() then raise exception 'Only the client or a Super Admin can raise a complaint.'; end if;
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
end $$;

revoke execute on function public.app_portal_client(), public.app_staff_any(), public.app_ticket_resolver(), public.app_ticket_approver(),
  public.app_staff_rows(text), public.staff_portal_data(text), public.staff_tickets_list(), public.staff_ticket_action(text,text,jsonb) from public, anon;
revoke execute on function public.app_staff_rows(text) from authenticated;
grant execute on function public.app_portal_client(), public.app_staff_any(), public.app_ticket_resolver(), public.app_ticket_approver(),
  public.staff_portal_data(text), public.staff_tickets_list(), public.staff_ticket_action(text,text,jsonb) to authenticated;

-- A client may also download their own agreement file.
drop policy if exists "scope: staff files" on storage.objects;
create policy "scope: staff files" on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'library-docs' or name not like '%/staff-%'
         or greatest((select public.app_staff_rank('clients')), (select public.app_staff_rank('onboarding'))) >= 1
         or name = (select x->'agreement'->>'path' from jsonb_array_elements(public.app_staff_rows_own()) x limit 1));

-- To undo: drop table public.staff_tickets; drop the three staff_portal / staff_ticket functions; run the storage policy block of 20261215_staffing.sql again.
