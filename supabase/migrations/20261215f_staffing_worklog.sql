-- Staffing: weekly Work Summary (2026-12-15). Run ONCE in the Supabase SQL editor, after 20261215e_ping_staffing_client_channels.sql. Safe to run again.
-- Adds the Work Summary list ('staff:worklog') to the Staffing protection. Anyone who can open any Staffing page may save their own weekly
-- report; the app decides whose report each person may read, write and review.
create or replace function public.staff_section(k text) returns text language sql immutable as $$
  select case k
    when 'staff:clients' then 'clients' when 'staff:onboarding' then 'onboarding' when 'staff:config' then 'onboarding'
    when 'staff:openings' then 'hiring' when 'staff:moves' then 'deployment'
    when 'staff:visits' then 'visits' when 'staff:visitplans' then 'visits'
    when 'staff:payrolls' then 'payrolls'
    when 'staff:invoices' then 'billing' when 'staff:receipts' then 'billing'
    when 'staff:reports' then 'report'
    when 'staff:worklog' then 'worklog'
    else '' end;
$$;

create or replace function public.app_staff_rank(sect text) returns int
language sql stable security definer set search_path = public as $$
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
$$;
revoke execute on function public.app_staff_rank(text) from public, anon;
grant execute on function public.app_staff_rank(text) to authenticated;
