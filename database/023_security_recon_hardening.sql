-- 023: security recon hardening (Dec 22, 2026)
-- Safe rollout: FIRST flag the operator account, then run this file:
--   update public.profiles set is_operator = true where email = '<operator email>';
-- If profiles.is_operator does not exist yet, run 015 first, flag the
-- operator, then run this file. Server handlers use service_role and
-- keep working either way.

do $$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.leads') is null
     or to_regclass('public.orders') is null then
    raise exception '023: profiles/leads/orders missing; apply earlier migrations first.';
  end if;
end $$;

alter table public.profiles
  add column if not exists is_operator boolean not null default false;

create or replace function public.is_chatsuki_operator()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_operator);
$$;
revoke execute on function public.is_chatsuki_operator() from public, anon;
grant execute on function public.is_chatsuki_operator() to authenticated, service_role;

-- Remove every permissive authenticated pipeline policy, known or legacy.
do $$
declare pol record;
begin
  for pol in
    select policyname, tablename from pg_policies
    where schemaname = 'public' and tablename in ('leads','orders')
      and 'authenticated' = any(roles)
      and cmd in ('SELECT','UPDATE','ALL')
      and coalesce(qual,'') not like '%is_chatsuki_operator%'
      and coalesce(qual,'') not like '%owner_id = auth.uid()%'
  loop
    execute format('drop policy if exists %I on public.%I', pol.policyname, pol.tablename);
  end loop;
end $$;

drop policy if exists "leads: operators may view the pipeline (GT-303)" on public.leads;
create policy "leads: operators may view the pipeline (GT-303)"
  on public.leads for select to authenticated using (public.is_chatsuki_operator());
drop policy if exists "leads: operators may update pipeline status (GT-303)" on public.leads;
create policy "leads: operators may update pipeline status (GT-303)"
  on public.leads for update to authenticated
  using (public.is_chatsuki_operator()) with check (public.is_chatsuki_operator());

drop policy if exists "orders: operators may view the pipeline (GT-303)" on public.orders;
create policy "orders: operators may view the pipeline (GT-303)"
  on public.orders for select to authenticated using (public.is_chatsuki_operator());
drop policy if exists "orders: operators may update pipeline status (GT-303)" on public.orders;
create policy "orders: operators may update pipeline status (GT-303)"
  on public.orders for update to authenticated
  using (public.is_chatsuki_operator()) with check (public.is_chatsuki_operator());

-- Agent API scoping column for leads (orders got one in 019).
alter table public.leads
  add column if not exists business_id uuid references public.businesses(id) on delete set null;
create index if not exists leads_business_id_idx on public.leads(business_id);

-- Direct anon inserts bypass Vercel throttles, so cap them in Postgres.
-- Global ceiling only; normal intake is far below this.
create or replace function public.cap_anon_intake()
returns trigger language plpgsql security definer set search_path = public as $$
declare recent_count integer;
begin
  if coalesce(auth.role(), '') <> 'anon' then
    return new;
  end if;
  execute format('select count(*) from public.%I where created_at > now() - interval ''1 minute''', tg_table_name)
    into recent_count;
  if recent_count >= 60 then
    raise exception 'intake rate limit exceeded' using errcode = '53400';
  end if;
  return new;
end;
$$;
drop trigger if exists leads_cap_anon_intake on public.leads;
create trigger leads_cap_anon_intake before insert on public.leads
  for each row execute function public.cap_anon_intake();
drop trigger if exists orders_cap_anon_intake on public.orders;
create trigger orders_cap_anon_intake before insert on public.orders
  for each row execute function public.cap_anon_intake();

-- Demo slug was resolving to a differently named business. Clear only
-- that mismatch; never rename a customer business from a migration.
update public.businesses
set slug = null
where slug = 'kape-kalma' and lower(trim(name)) <> 'kape kalma';
