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
