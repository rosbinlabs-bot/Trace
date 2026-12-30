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
