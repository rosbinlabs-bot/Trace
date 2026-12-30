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
