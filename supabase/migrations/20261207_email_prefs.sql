-- Email alert preference per person: 'off' | 'high' (high-priority notifications only, the default when no
-- row exists) | 'all'. Read by the send-push edge function (service role); each person edits only their own row.
create table if not exists public.email_prefs (
  tenant_id   text not null,
  user_email  text not null,
  mode        text not null default 'high' check (mode in ('off', 'high', 'all')),
  updated_at  timestamptz not null default now(),
  primary key (tenant_id, user_email)
);

alter table public.email_prefs enable row level security;

drop policy if exists "own email prefs" on public.email_prefs;
create policy "own email prefs" on public.email_prefs
  for all to authenticated
  using      (lower(user_email) = lower(auth.jwt() ->> 'email') and tenant_id = public.current_tenant_id()::text)
  with check (lower(user_email) = lower(auth.jwt() ->> 'email') and tenant_id = public.current_tenant_id()::text);
