-- Onsites page (Views -> Onsites). Run in the Supabase SQL editor. It is safe to run even if 20261210_incentives_access.sql
-- was already run (it recreates the same objects and covers both).
--
-- Manual onsite entries are stored one per admin_data row, keyed 'onsite:<id>'. The existing admin_data write policy only
-- lets Administration editors save, so this ADDS a policy that lets any active non-client account write 'onsite:%' rows
-- (and keeps the 'inc:%' one from the Incentives script). Clients must never read them.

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
  with check ((key like 'inc:%' or key like 'onsite:%') and tenant_id::text = public.current_tenant_id()::text and (select public.can_write_incentives()));

drop policy if exists "incentive rows writable by active staff (update)" on public.admin_data;
create policy "incentive rows writable by active staff (update)" on public.admin_data
  for update to authenticated
  using      ((key like 'inc:%' or key like 'onsite:%') and tenant_id::text = public.current_tenant_id()::text and (select public.can_write_incentives()))
  with check ((key like 'inc:%' or key like 'onsite:%') and tenant_id::text = public.current_tenant_id()::text and (select public.can_write_incentives()));

drop policy if exists "scope: client keys" on public.admin_data;
create policy "scope: client keys" on public.admin_data as restrictive for select to authenticated
  using (not (select public.app_is_client())
         or ( key not in ('users','billing','budgetTargets','productivity','incentiveSettings')
              and key not like 'inc:%'
              and key not like 'onsite:%'
              and ( key not like 'cf:%' or split_part(key,':',2) = (select public.app_me())->>'project' ) ));
