-- User records never hold a password (sign-in is handled by Supabase Auth). Older records still did:
-- strip it on every write, so an out-of-date open tab cannot put it back, then clear what is stored.
create or replace function public.strip_user_passwords() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if new.key = 'users' and jsonb_typeof(new.value) = 'array' then
    new.value := coalesce((select jsonb_agg(case when jsonb_typeof(u) = 'object' then u - 'password' else u end order by i)
                           from jsonb_array_elements(new.value) with ordinality x(u, i)), '[]'::jsonb);
  end if;
  return new;
end $$;
drop trigger if exists "strip passwords" on public.admin_data;
create trigger "strip passwords" before insert or update on public.admin_data
  for each row execute function public.strip_user_passwords();
update public.admin_data set value = value
 where key = 'users' and jsonb_typeof(value) = 'array'
   and exists (select 1 from jsonb_array_elements(value) u where u ? 'password');
