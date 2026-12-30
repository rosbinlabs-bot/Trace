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
