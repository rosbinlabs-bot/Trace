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
