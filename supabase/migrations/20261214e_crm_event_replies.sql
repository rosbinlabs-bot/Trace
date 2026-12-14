-- CRM calendar replies (2026-12-14). Run ONCE in the Supabase SQL editor, after 20261214d_crm_roles.sql. Safe to run again.
--
-- When someone invited to a CRM calendar event answers Yes / No / Maybe, the answer is saved as one small row per person per
-- event, keyed 'crmrsvp:<event id>:<email>'. Any active staff account may save these (not only CRM editors), because an
-- invited teammate may have no CRM rights at all. Clients can never read them.
--
-- To undo: re-run 20261212_hardening.sql (section 3) and 20261211_onsites_access.sql's "scope: client keys" policy.

drop policy if exists "incentive rows writable by active staff (insert)" on public.admin_data;
create policy "incentive rows writable by active staff (insert)" on public.admin_data
  for insert to authenticated
  with check ((key like 'inc:%' or key like 'onsite:%' or key like 'err:%' or key like 'crmrsvp:%') and tenant_id::text = public.current_tenant_id()::text and (select public.can_write_incentives()));

drop policy if exists "incentive rows writable by active staff (update)" on public.admin_data;
create policy "incentive rows writable by active staff (update)" on public.admin_data
  for update to authenticated
  using      ((key like 'inc:%' or key like 'onsite:%' or key like 'err:%' or key like 'crmrsvp:%') and tenant_id::text = public.current_tenant_id()::text and (select public.can_write_incentives()))
  with check ((key like 'inc:%' or key like 'onsite:%' or key like 'err:%' or key like 'crmrsvp:%') and tenant_id::text = public.current_tenant_id()::text and (select public.can_write_incentives()));

drop policy if exists "scope: client keys" on public.admin_data;
create policy "scope: client keys" on public.admin_data as restrictive for select to authenticated
  using (not (select public.app_is_client())
         or ( key not in ('users','billing','budgetTargets','productivity','incentiveSettings')
              and key not like 'inc:%'
              and key not like 'onsite:%'
              and key not like 'err:%'
              and key not like 'crmrsvp:%'
              and ( key not like 'cf:%' or split_part(key,':',2) = (select public.app_me())->>'project' ) ));
