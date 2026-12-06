-- Clover live market simulation, part 2 of 3: schema, policies and backfill.
-- Funding types: 'shares' (priced per share, pays dividends), 'equity' (stake, no dividends),
-- 'fixed_gain' (shown as "Loan", repaid with the fixed gain at maturity).

alter table public.listings
  add column if not exists duration_minutes integer not null default 60 check (duration_minutes > 0),
  add column if not exists share_price numeric(14, 2) not null default 1000 check (share_price > 0),
  add column if not exists units_sold numeric(18, 4) not null default 0,
  add column if not exists pool_value numeric(16, 2) not null default 0,
  add column if not exists dividend_ratio numeric(4, 2) not null default 0.40 check (dividend_ratio between 0 and 1),
  add column if not exists dividends_paid numeric(16, 2) not null default 0,
  add column if not exists funding_ends_at timestamptz,
  add column if not exists funded_at timestamptz,
  add column if not exists matures_at timestamptz,
  add column if not exists settled_at timestamptz;

alter table public.investments
  add column if not exists units numeric(18, 4) not null default 0,
  add column if not exists unit_price numeric(14, 2),
  add column if not exists dividends_received numeric(14, 2) not null default 0,
  add column if not exists settled_amount numeric(14, 2);

-- Value history of every project pool. One row per fund movement.
create table if not exists public.pool_events (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  kind text not null check (kind in ('raise', 'profit', 'dividend', 'disbursement', 'settlement', 'refund')),
  amount numeric(16, 2) not null default 0,
  pool_value_after numeric(16, 2) not null default 0,
  nav_after numeric(18, 6) not null default 0,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists pool_events_listing_idx on public.pool_events(listing_id, created_at);

-- Simulation switch and tick lock (single row).
create table if not exists public.sim_state (
  id integer primary key default 1 check (id = 1),
  enabled boolean not null default true,
  intensity text not null default 'normal' check (intensity in ('low', 'normal', 'high')),
  last_tick_at timestamptz
);
insert into public.sim_state (id) values (1) on conflict (id) do nothing;

create table if not exists public.sim_log (
  id bigserial primary key,
  kind text not null,
  detail text not null,
  created_at timestamptz not null default now()
);

alter table public.pool_events enable row level security;
alter table public.sim_state enable row level security;
alter table public.sim_log enable row level security;

drop policy if exists "pool_events_read" on public.pool_events;
create policy "pool_events_read" on public.pool_events for select to authenticated using (true);
drop policy if exists "sim_state_admin_read" on public.sim_state;
create policy "sim_state_admin_read" on public.sim_state for select using (public.is_admin());
drop policy if exists "sim_log_admin_read" on public.sim_log;
create policy "sim_log_admin_read" on public.sim_log for select using (public.is_admin());

-- Everyone signed in can follow projects that are live, running or finished.
drop policy if exists "listings_read" on public.listings;
create policy "listings_read" on public.listings for select using (
  status in ('active', 'funded', 'in_progress', 'matured', 'closed')
  or farmer_id = auth.uid()
  or public.is_admin()
);

-- One investor, one vote: investors in a project can see how everyone voted.
drop policy if exists "votes_read" on public.disbursement_votes;
create policy "votes_read" on public.disbursement_votes for select using (
  public.is_admin()
  or investor_id = auth.uid()
  or exists (
    select 1 from public.disbursement_requests d
    where d.id = disbursement_votes.request_id
      and (d.farmer_id = auth.uid() or public.has_invested(d.listing_id, auth.uid()))
  )
);

-- Co-investors can see who else is in the same project (needed to show "x of y voted").
drop policy if exists "investments_read" on public.investments;
create policy "investments_read" on public.investments for select using (
  investor_id = auth.uid()
  or public.is_admin()
  or public.has_invested(listing_id, auth.uid())
  or exists (select 1 from public.listings l where l.id = investments.listing_id and l.farmer_id = auth.uid())
);

-- Funding window starts when a listing goes live.
create or replace function public.listings_set_windows()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'active' and new.funding_ends_at is null then
    new.funding_ends_at := now() + interval '60 minutes';
  end if;
  return new;
end;
$$;

drop trigger if exists listings_windows on public.listings;
create trigger listings_windows before insert or update on public.listings
  for each row execute function public.listings_set_windows();

-- Backfill existing data into the new model.
update public.investments i
set units = round(i.amount / l.share_price, 4), unit_price = l.share_price
from public.listings l
where l.id = i.listing_id and i.units = 0;

update public.listings l
set units_sold = coalesce((
      select sum(i.units) from public.investments i
      where i.listing_id = l.id and i.status = 'active'), 0),
    pool_value = l.amount_raised
where l.units_sold = 0 and l.pool_value = 0;

update public.listings
set status = 'in_progress',
    funded_at = now(),
    matures_at = now() + make_interval(mins => duration_minutes)
where status = 'funded' or (status = 'active' and amount_raised >= amount_requested);

update public.listings
set funding_ends_at = now() + interval '6 hours'
where status = 'active' and funding_ends_at is null;

-- Live updates for the browser.
do $$
declare t text;
begin
  foreach t in array array['listings', 'disbursement_requests', 'disbursement_votes', 'pool_events', 'investments']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then null;
    end;
  end loop;
end $$;
