-- Incentives (Team Management -> Incentives). Run in the Supabase SQL editor AFTER the earlier 20261209 scripts.
--
-- Approvals and closure certificates are stored as small admin_data rows keyed 'inc:...' (one row per decision),
-- the same way Clients' Feedback uses 'cf:...'. The existing admin_data write policy only lets Administration
-- editors save, which would silently block a Project Manager / Project Head / Strategic Lead from confirming or
-- approving. This ADDS a policy that lets any active non-client account write 'inc:%' rows only; WHO may confirm or
-- approve is enforced in the app (project role + designation). Rates live in the normal 'incentiveSettings' row
-- (Administration editors only, unchanged).
-- Clients must never read any of it -- the client-key filter is extended to cover both.

create or replace function public.can_write_incentives()
returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_me() is not null and not public.app_is_client();
$$;
revoke execute on function public.can_write_incentives() from public, anon;
grant execute on function public.can_write_incentives() to authenticated;

drop policy if exists "incentive rows writable by active staff (insert)" on public.admin_data;
create policy "incentive rows writable by active staff (insert)" on public.admin_data
  for insert to authenticated
  with check (key like 'inc:%' and tenant_id::text = public.current_tenant_id()::text and (select public.can_write_incentives()));

drop policy if exists "incentive rows writable by active staff (update)" on public.admin_data;
create policy "incentive rows writable by active staff (update)" on public.admin_data
  for update to authenticated
  using      (key like 'inc:%' and tenant_id::text = public.current_tenant_id()::text and (select public.can_write_incentives()))
  with check (key like 'inc:%' and tenant_id::text = public.current_tenant_id()::text and (select public.can_write_incentives()));

-- clients: hide incentive rows and settings too
drop policy if exists "scope: client keys" on public.admin_data;
create policy "scope: client keys" on public.admin_data as restrictive for select to authenticated
  using (not (select public.app_is_client())
         or ( key not in ('users','billing','budgetTargets','productivity','incentiveSettings')
              and key not like 'inc:%'
              and ( key not like 'cf:%' or split_part(key,':',2) = (select public.app_me())->>'project' ) ));
