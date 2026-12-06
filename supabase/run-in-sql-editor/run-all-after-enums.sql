-- Clover: everything after the enums, in one paste (simulation, admin platform, autopilot, messenger, root admin, stake ledger, unread counters).
-- Run 1-simulation-enums.sql FIRST and on its own. Safe to run more than once.

-- Clover live market simulation: schema, money functions, voting, settlement.
-- Run AFTER 1-simulation-enums.sql has finished. Safe to run more than once.

-- ===== 20260104000001_simulation_schema.sql =====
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

-- ===== 20260104000002_simulation_money.sql =====
-- Clover live market simulation, part 3 of 4: money movement.
-- Every function is security definer and locks the listing row first, so concurrent bots
-- and humans cannot overfill a raise or double-spend a pool.

-- Releases every open offer on a listing and returns the reserved money to each investor.
create or replace function public.release_pending_offers(p_listing_id uuid, p_message text)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  r public.offers;
  v_reserved numeric;
  v_title text;
  v_count integer := 0;
begin
  select title into v_title from public.listings where id = p_listing_id;
  for r in
    select * from public.offers o
    where o.listing_id = p_listing_id and o.status in ('pending', 'countered')
    for update
  loop
    v_reserved := coalesce(r.reserved_amount, r.amount);
    update public.wallets
    set balance = balance + v_reserved,
        escrow_balance = greatest(escrow_balance - v_reserved, 0),
        mediation_balance = greatest(mediation_balance - v_reserved, 0)
    where user_id = r.investor_id;

    update public.offers
    set status = 'rejected', reserved_amount = 0, latest_message = p_message
    where id = r.id;

    insert into public.notifications (user_id, title, body, href)
    values (r.investor_id, 'Offer closed, funds returned',
            'Your offer on "' || v_title || '" was closed. ' || p_message, '/offers/' || r.id::text);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- The one place an investment is created. Caps the amount at what the raise still needs,
-- issues units, and moves the listing to in_progress the moment the raise is complete.
-- p_debit = false when the investor's money is already reserved (an accepted offer).
create or replace function public.apply_investment(
  p_listing_id uuid,
  p_investor_id uuid,
  p_amount numeric,
  p_debit boolean default true
)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_remaining numeric;
  v_amt numeric;
  v_units numeric;
  v_bal numeric;
  v_full boolean;
  v_pool numeric;
  v_sold numeric;
begin
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found then
    raise exception 'Opportunity not found';
  end if;
  if v_l.status <> 'active' then
    raise exception 'This opportunity is not open for investment';
  end if;
  if v_l.farmer_id = p_investor_id then
    raise exception 'You cannot invest in your own opportunity';
  end if;

  v_remaining := v_l.amount_requested - v_l.amount_raised;
  v_amt := least(round(p_amount, 2), v_remaining);
  if v_amt <= 0 then
    raise exception 'This opportunity is already fully funded';
  end if;

  if p_debit then
    select balance into v_bal from public.wallets w where w.user_id = p_investor_id for update;
    if v_bal is null or v_bal < v_amt then
      raise exception 'Insufficient wallet balance. Fund your wallet first.';
    end if;
    update public.wallets set balance = balance - v_amt where user_id = p_investor_id;
  end if;

  update public.wallets set escrow_balance = escrow_balance + v_amt where user_id = v_l.farmer_id;

  v_units := round(v_amt / v_l.share_price, 4);
  insert into public.investments (listing_id, investor_id, amount, units, unit_price)
  values (p_listing_id, p_investor_id, v_amt, v_units, v_l.share_price)
  on conflict (listing_id, investor_id) do update
    set amount = public.investments.amount + excluded.amount,
        units = public.investments.units + excluded.units,
        status = 'active';

  v_full := v_l.amount_raised + v_amt >= v_l.amount_requested;

  update public.listings
  set amount_raised = amount_raised + v_amt,
      units_sold = units_sold + v_units,
      pool_value = pool_value + v_amt,
      status = case when v_full then 'in_progress'::public.listing_status else status end,
      funded_at = case when v_full then now() else funded_at end,
      matures_at = case when v_full then now() + make_interval(mins => duration_minutes) else matures_at end
  where id = p_listing_id
  returning pool_value, units_sold into v_pool, v_sold;

  insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
  values (p_listing_id, 'raise', v_amt, v_pool, case when v_sold > 0 then v_pool / v_sold else 0 end, 'Investment received');

  insert into public.transactions (user_id, type, amount, status, reference, description, listing_id, metadata)
  values (p_investor_id, 'investment', v_amt, 'completed',
          'INV-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
          'Investment in ' || v_l.title, p_listing_id,
          jsonb_build_object('farmer_id', v_l.farmer_id, 'units', v_units));

  insert into public.notifications (user_id, title, body, href)
  values (v_l.farmer_id, 'New investment',
          'An investor put ' || v_amt || ' into "' || v_l.title || '".', '/listings/' || p_listing_id::text);

  if v_full then
    perform public.release_pending_offers(p_listing_id, 'The raise was completed before this offer was accepted.');
    insert into public.notifications (user_id, title, body, href)
    select i.investor_id, 'Project in progress',
           '"' || v_l.title || '" is fully funded. You now have voting rights on how its funds are used.',
           '/listings/' || p_listing_id::text
    from public.investments i where i.listing_id = p_listing_id and i.status = 'active';
    insert into public.notifications (user_id, title, body, href)
    values (v_l.farmer_id, 'Raise complete',
            '"' || v_l.title || '" is fully funded. You can now request funds from investors.',
            '/disbursements');
  end if;

  return v_amt;
end;
$$;

create or replace function public.invest(p_listing_id uuid, p_amount numeric)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;
  perform public.apply_investment(p_listing_id, auth.uid(), p_amount, true);
  select i.id into v_id from public.investments i
  where i.listing_id = p_listing_id and i.investor_id = auth.uid();
  return v_id;
end;
$$;

create or replace function public.respond_offer(
  p_offer_id uuid,
  p_action text,
  p_amount numeric,
  p_equity_offered numeric,
  p_fixed_gain_rate numeric,
  p_duration_months integer,
  p_message text
)
returns public.offer_status
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_offer public.offers;
  v_listing public.listings;
  v_counterparty uuid;
  v_snapshot jsonb;
  v_reserved numeric;
  v_remaining numeric;
  v_new_amount numeric;
  v_diff numeric;
  v_balance numeric;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_offer from public.offers o where o.id = p_offer_id for update;
  if not found then
    raise exception 'Offer not found';
  end if;
  if auth.uid() not in (v_offer.investor_id, v_offer.farmer_id) then
    raise exception 'You are not part of this negotiation';
  end if;
  if v_offer.status not in ('pending', 'countered') then
    raise exception 'This negotiation has already ended';
  end if;

  select * into v_listing from public.listings l where l.id = v_offer.listing_id for update;
  v_counterparty := case when auth.uid() = v_offer.investor_id then v_offer.farmer_id else v_offer.investor_id end;
  v_reserved := coalesce(v_offer.reserved_amount, v_offer.amount);
  v_remaining := v_listing.amount_requested - v_listing.amount_raised;

  if p_action = 'accept' then
    if v_offer.updated_by = auth.uid() then
      raise exception 'Wait for the other party to respond to your latest terms';
    end if;
    if v_listing.status <> 'active' then
      raise exception 'This opportunity is no longer raising funds';
    end if;
    if v_offer.amount > v_remaining then
      raise exception 'This amount is more than the farm still needs (% remaining). Adjust the amount first.', v_remaining;
    end if;

    v_diff := v_offer.amount - v_reserved;
    if v_diff <> 0 then
      select balance into v_balance from public.wallets w where w.user_id = v_offer.investor_id for update;
      if v_diff > 0 and v_balance < v_diff then
        raise exception 'The investor needs % more in their wallet to cover the agreed amount', v_diff;
      end if;
      update public.wallets
      set balance = balance - v_diff,
          escrow_balance = escrow_balance + v_diff,
          mediation_balance = mediation_balance + v_diff
      where user_id = v_offer.investor_id;
    end if;

    update public.offers
    set status = 'accepted', latest_message = coalesce(p_message, latest_message),
        updated_by = auth.uid(), reserved_amount = 0
    where id = p_offer_id;

    -- The reserved money leaves the investor's escrow and goes into the project.
    update public.wallets
    set escrow_balance = greatest(escrow_balance - v_offer.amount, 0),
        mediation_balance = greatest(mediation_balance - v_offer.amount, 0)
    where user_id = v_offer.investor_id;

    perform public.apply_investment(v_offer.listing_id, v_offer.investor_id, v_offer.amount, false);

    if p_message is not null and length(trim(p_message)) > 0 then
      insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
      values (p_offer_id, auth.uid(), p_message,
              jsonb_build_object('amount', v_offer.amount, 'status', 'accepted'));
    end if;

    insert into public.notifications (user_id, title, body, href)
    values (v_counterparty, 'Offer accepted',
            'An offer of ' || v_offer.amount || ' on "' || v_listing.title || '" was accepted.',
            '/offers/' || p_offer_id::text);

    return 'accepted';
  end if;

  if p_action = 'reject' then
    update public.offers
    set status = 'rejected', latest_message = coalesce(p_message, latest_message),
        updated_by = auth.uid(), reserved_amount = 0
    where id = p_offer_id;

    update public.wallets
    set balance = balance + v_reserved,
        escrow_balance = greatest(escrow_balance - v_reserved, 0),
        mediation_balance = greatest(mediation_balance - v_reserved, 0)
    where user_id = v_offer.investor_id;

    if p_message is not null and length(trim(p_message)) > 0 then
      insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
      values (p_offer_id, auth.uid(), p_message, jsonb_build_object('status', 'rejected'));
    end if;

    insert into public.notifications (user_id, title, body, href)
    values (v_counterparty, 'Offer rejected',
            'An offer on "' || v_listing.title || '" was rejected and funds were returned.',
            '/offers/' || p_offer_id::text);

    return 'rejected';
  end if;

  if p_action = 'counter' then
    v_new_amount := coalesce(p_amount, v_offer.amount);
    if v_new_amount < 1000 then
      raise exception 'The amount must be at least 1000';
    end if;
    if v_new_amount > v_remaining then
      raise exception 'The farm only needs % more, so the amount cannot be higher', v_remaining;
    end if;
    if p_message is null or length(trim(p_message)) < 2 then
      raise exception 'Include a message with your counter-offer';
    end if;

    if auth.uid() = v_offer.investor_id and v_new_amount <> v_reserved then
      v_diff := v_new_amount - v_reserved;
      select balance into v_balance from public.wallets w where w.user_id = v_offer.investor_id for update;
      if v_diff > 0 and v_balance < v_diff then
        raise exception 'Insufficient wallet balance to raise the offer. Fund your wallet first.';
      end if;
      update public.wallets
      set balance = balance - v_diff,
          escrow_balance = escrow_balance + v_diff,
          mediation_balance = mediation_balance + v_diff
      where user_id = v_offer.investor_id;
      v_reserved := v_new_amount;
    end if;

    update public.offers
    set status = 'countered',
        amount = v_new_amount,
        equity_offered = coalesce(p_equity_offered, equity_offered),
        fixed_gain_rate = coalesce(p_fixed_gain_rate, fixed_gain_rate),
        duration_months = coalesce(p_duration_months, duration_months),
        latest_message = p_message,
        updated_by = auth.uid(),
        reserved_amount = v_reserved
    where id = p_offer_id;

    v_snapshot := jsonb_build_object(
      'amount', v_new_amount,
      'equity_offered', coalesce(p_equity_offered, v_offer.equity_offered),
      'fixed_gain_rate', coalesce(p_fixed_gain_rate, v_offer.fixed_gain_rate),
      'duration_months', coalesce(p_duration_months, v_offer.duration_months),
      'status', 'countered'
    );

    insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
    values (p_offer_id, auth.uid(), p_message, v_snapshot);

    insert into public.notifications (user_id, title, body, href)
    values (v_counterparty, 'Offer adjusted',
            'Terms were adjusted on an offer for "' || v_listing.title || '".',
            '/offers/' || p_offer_id::text);

    return 'countered';
  end if;

  raise exception 'Unknown offer action';
end;
$$;

revoke execute on function public.release_pending_offers(uuid, text) from public, anon, authenticated;
revoke execute on function public.apply_investment(uuid, uuid, numeric, boolean) from public, anon, authenticated;
grant execute on function public.release_pending_offers(uuid, text) to service_role;
grant execute on function public.apply_investment(uuid, uuid, numeric, boolean) to service_role;

-- ===== 20260104000003_simulation_lifecycle.sql =====
-- Clover live market simulation, part 4 of 4: profit, dividends, voting, settlement.
-- Pool value always equals the project funds the farmer holds in escrow:
--   + investments, + retained profit, - approved disbursements (booked as a loss to the pool).
-- Share value = pool_value / units_sold. Only 'shares' listings pay dividends.

create or replace function public.apply_profit(p_listing_id uuid, p_amount numeric, p_mint boolean default false)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_dividend numeric := 0;
  v_retained numeric;
  v_pool numeric;
  v_share numeric;
  r record;
begin
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found then
    raise exception 'Opportunity not found';
  end if;
  if v_l.status <> 'in_progress' then
    raise exception 'Profit can only be added while the project is in progress';
  end if;
  if p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;

  if v_l.funding_model = 'shares' and v_l.units_sold > 0 then
    v_dividend := round(p_amount * v_l.dividend_ratio, 2);
  end if;
  v_retained := p_amount - v_dividend;

  update public.wallets set escrow_balance = escrow_balance + v_retained where user_id = v_l.farmer_id;

  update public.listings
  set pool_value = pool_value + v_retained,
      dividends_paid = dividends_paid + v_dividend
  where id = p_listing_id
  returning pool_value into v_pool;

  insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
  values (p_listing_id, 'profit', p_amount, v_pool,
          case when v_l.units_sold > 0 then v_pool / v_l.units_sold else 0 end,
          case when p_mint then 'Project profit (simulated)' else 'Profit added by the farmer' end);

  if v_dividend > 0 then
    for r in
      select i.investor_id, i.units from public.investments i
      where i.listing_id = p_listing_id and i.status = 'active' and i.units > 0
    loop
      v_share := round(v_dividend * r.units / v_l.units_sold, 2);
      if v_share >= 0.01 then
        update public.wallets set balance = balance + v_share where user_id = r.investor_id;
        update public.investments
        set dividends_received = dividends_received + v_share
        where listing_id = p_listing_id and investor_id = r.investor_id;
        insert into public.transactions (user_id, type, amount, status, reference, description, listing_id, metadata)
        values (r.investor_id, 'investment_return', v_share, 'completed',
                'DIV-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
                'Dividend from ' || v_l.title, p_listing_id,
                jsonb_build_object('kind', 'dividend'));
        insert into public.notifications (user_id, title, body, href)
        values (r.investor_id, 'Dividend received',
                'You received a dividend of ' || v_share || ' from "' || v_l.title || '".',
                '/listings/' || p_listing_id::text);
      end if;
    end loop;
    insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
    values (p_listing_id, 'dividend', v_dividend, v_pool,
            case when v_l.units_sold > 0 then v_pool / v_l.units_sold else 0 end, 'Dividends paid to shareholders');
  end if;

  return v_retained;
end;
$$;

-- A farmer adds profit from their own available balance.
create or replace function public.inject_profit(p_listing_id uuid, p_amount numeric)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_bal numeric;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select * into v_l from public.listings l where l.id = p_listing_id;
  if not found or v_l.farmer_id <> auth.uid() then
    raise exception 'You do not own this opportunity';
  end if;
  if p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;
  select balance into v_bal from public.wallets w where w.user_id = auth.uid() for update;
  if v_bal is null or v_bal < p_amount then
    raise exception 'Insufficient wallet balance to add this profit';
  end if;
  update public.wallets set balance = balance - p_amount where user_id = auth.uid();
  return public.apply_profit(p_listing_id, p_amount, false);
end;
$$;

-- Funding proposals. One open proposal per project, capped by the pool.
create or replace function public.create_disbursement_request(
  p_listing_id uuid,
  p_farmer_id uuid,
  p_amount numeric,
  p_purpose text,
  p_bank_name text,
  p_bank_account_number text,
  p_bank_account_name text,
  p_voting_minutes integer
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_id uuid;
begin
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found or v_l.farmer_id <> p_farmer_id then
    raise exception 'You do not own this opportunity';
  end if;
  if v_l.status <> 'in_progress' then
    raise exception 'This opportunity cannot be disbursed yet. The raise must be complete.';
  end if;
  if v_l.matures_at is not null and now() >= v_l.matures_at then
    raise exception 'This project has matured';
  end if;
  if p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;
  if p_purpose is null or length(trim(p_purpose)) < 10 then
    raise exception 'Please describe how the funds will be used';
  end if;
  if exists (select 1 from public.disbursement_requests d where d.listing_id = p_listing_id and d.status = 'pending') then
    raise exception 'There is already a proposal open for voting';
  end if;
  if p_amount > v_l.pool_value then
    raise exception 'Amount exceeds the uncommitted funds for this opportunity';
  end if;

  insert into public.disbursement_requests (
    listing_id, farmer_id, amount, purpose, bank_name, bank_account_number,
    bank_account_name, status, voting_ends_at
  )
  values (
    p_listing_id, p_farmer_id, p_amount, p_purpose, p_bank_name, p_bank_account_number,
    p_bank_account_name, 'pending', now() + make_interval(mins => greatest(p_voting_minutes, 1))
  )
  returning id into v_id;

  insert into public.notifications (user_id, title, body, href)
  select i.investor_id, 'New funding proposal',
         'The farmer requested ' || p_amount || ' from "' || v_l.title || '". You have one vote.',
         '/disbursements/' || v_id::text
  from public.investments i
  where i.listing_id = p_listing_id and i.status = 'active';

  return v_id;
end;
$$;

drop function if exists public.request_disbursement(uuid, numeric, text, text, text, text, integer);
create or replace function public.request_disbursement(
  p_listing_id uuid,
  p_amount numeric,
  p_purpose text,
  p_bank_name text,
  p_bank_account_number text,
  p_bank_account_name text,
  p_voting_minutes integer default 3
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  return public.create_disbursement_request(
    p_listing_id, auth.uid(), p_amount, p_purpose, p_bank_name,
    p_bank_account_number, p_bank_account_name, p_voting_minutes
  );
end;
$$;

-- Bots vote through the server. Humans keep using cast_vote.
create or replace function public.sim_cast_vote(p_request_id uuid, p_investor_id uuid, p_vote public.vote_choice)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_request public.disbursement_requests;
begin
  select * into v_request from public.disbursement_requests d where d.id = p_request_id for update;
  if not found or v_request.status <> 'pending' or now() > v_request.voting_ends_at then
    raise exception 'Voting is closed for this proposal';
  end if;
  if not public.has_invested(v_request.listing_id, p_investor_id) then
    raise exception 'Only investors in this opportunity can vote';
  end if;
  insert into public.disbursement_votes (request_id, investor_id, vote)
  values (p_request_id, p_investor_id, p_vote)
  on conflict (request_id, investor_id) do update set vote = excluded.vote;
end;
$$;

-- One investor, one vote. Passes only when approvals are over 50% of all investors.
create or replace function public.finalize_disbursement(p_request_id uuid)
returns public.disbursement_status
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_request public.disbursement_requests;
  v_l public.listings;
  v_total integer;
  v_approve integer;
  v_pool numeric;
  v_result public.disbursement_status;
begin
  select * into v_request from public.disbursement_requests d where d.id = p_request_id for update;
  if not found then
    raise exception 'Proposal not found';
  end if;
  if v_request.status <> 'pending' or now() < v_request.voting_ends_at then
    return v_request.status;
  end if;

  select * into v_l from public.listings l where l.id = v_request.listing_id for update;

  select count(*) into v_total from public.investments
  where listing_id = v_request.listing_id and status = 'active';

  select count(*) into v_approve
  from public.disbursement_votes v
  join public.investments i
    on i.investor_id = v.investor_id and i.listing_id = v_request.listing_id and i.status = 'active'
  where v.request_id = p_request_id and v.vote = 'approve';

  if v_l.status = 'in_progress' and v_total > 0 and v_approve * 2 > v_total and v_request.amount <= v_l.pool_value then
    v_result := 'disbursed';
    update public.disbursement_requests set status = 'disbursed' where id = p_request_id;

    update public.wallets
    set escrow_balance = greatest(escrow_balance - v_request.amount, 0),
        balance = balance + v_request.amount
    where user_id = v_request.farmer_id;

    update public.listings set pool_value = pool_value - v_request.amount
    where id = v_request.listing_id returning pool_value into v_pool;

    insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
    values (v_request.listing_id, 'disbursement', v_request.amount, v_pool,
            case when v_l.units_sold > 0 then v_pool / v_l.units_sold else 0 end,
            left(v_request.purpose, 120));

    insert into public.transactions (
      user_id, type, amount, status, reference, description,
      disbursement_request_id, listing_id, metadata
    )
    values (
      v_request.farmer_id, 'disbursement', v_request.amount, 'completed',
      'DIS-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
      'Approved funds credited to available balance', p_request_id, v_request.listing_id,
      jsonb_build_object('approve_votes', v_approve, 'eligible_votes', v_total)
    );
  else
    v_result := 'rejected';
    update public.disbursement_requests set status = 'rejected' where id = p_request_id;
  end if;

  insert into public.notifications (user_id, title, body, href)
  select u.uid,
         case when v_result = 'disbursed' then 'Proposal approved' else 'Proposal rejected' end,
         'Voting ended on a funding proposal for "' || v_l.title || '" (' || v_approve || ' of ' || v_total || ' approved).',
         '/disbursements/' || p_request_id::text
  from (
    select i.investor_id as uid from public.investments i
    where i.listing_id = v_request.listing_id and i.status = 'active'
    union select v_request.farmer_id
  ) u;

  return v_result;
end;
$$;

-- Maturity: pay everyone out and close the project.
create or replace function public.settle_listing(p_listing_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_paid numeric := 0;
  v_pay numeric;
  v_nav numeric;
  r record;
begin
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found or v_l.status <> 'in_progress' or v_l.matures_at is null or now() < v_l.matures_at then
    return 0;
  end if;

  update public.disbursement_requests set status = 'rejected'
  where listing_id = p_listing_id and status = 'pending';

  v_nav := case when v_l.units_sold > 0 then v_l.pool_value / v_l.units_sold else 0 end;

  for r in
    select i.id, i.investor_id, i.amount, i.units from public.investments i
    where i.listing_id = p_listing_id and i.status = 'active'
  loop
    if v_l.funding_model = 'fixed_gain' then
      v_pay := round(r.amount * (1 + coalesce(v_l.fixed_gain_rate, 0) / 100), 2);
    elsif v_l.units_sold > 0 then
      v_pay := round(r.units / v_l.units_sold * v_l.pool_value, 2);
    else
      v_pay := 0;
    end if;

    if v_pay > 0 then
      update public.wallets set balance = balance + v_pay where user_id = r.investor_id;
      insert into public.transactions (user_id, type, amount, status, reference, description, listing_id, metadata)
      values (r.investor_id, 'investment_return', v_pay, 'completed',
              'SET-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
              'Settlement of ' || v_l.title, p_listing_id,
              jsonb_build_object('kind', 'settlement', 'invested', r.amount));
    end if;
    update public.investments set status = 'completed', settled_amount = v_pay where id = r.id;
    insert into public.notifications (user_id, title, body, href)
    values (r.investor_id, 'Project matured',
            '"' || v_l.title || '" matured. You received ' || v_pay || ' for ' || r.amount || ' invested.',
            '/listings/' || p_listing_id::text);
    v_paid := v_paid + v_pay;
  end loop;

  -- The pool leaves the farmer's escrow. Anything the investors were not paid goes back to the farmer.
  update public.wallets
  set escrow_balance = greatest(escrow_balance - v_l.pool_value, 0),
      balance = balance + greatest(v_l.pool_value - v_paid, 0)
  where user_id = v_l.farmer_id;

  update public.listings
  set status = 'matured', settled_at = now(), pool_value = 0
  where id = p_listing_id;

  insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
  values (p_listing_id, 'settlement', v_paid, 0, v_nav, 'Project matured and was settled');

  insert into public.notifications (user_id, title, body, href)
  values (v_l.farmer_id, 'Project matured', '"' || v_l.title || '" has matured and investors were paid.',
          '/listings/' || p_listing_id::text);

  return v_paid;
end;
$$;

-- A raise that never filled: close it and give everyone their money back.
create or replace function public.expire_unfilled_listing(p_listing_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_count integer := 0;
  r record;
begin
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found or v_l.status <> 'active' or v_l.funding_ends_at is null or now() < v_l.funding_ends_at then
    return 0;
  end if;

  perform public.release_pending_offers(p_listing_id, 'The funding window ended before the raise was complete.');

  for r in
    select i.id, i.investor_id, i.amount from public.investments i
    where i.listing_id = p_listing_id and i.status = 'active'
  loop
    update public.wallets set balance = balance + r.amount where user_id = r.investor_id;
    update public.wallets set escrow_balance = greatest(escrow_balance - r.amount, 0) where user_id = v_l.farmer_id;
    update public.investments set status = 'cancelled' where id = r.id;
    insert into public.transactions (user_id, type, amount, status, reference, description, listing_id, metadata)
    values (r.investor_id, 'refund', r.amount, 'completed',
            'RFD-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
            'Refund: ' || v_l.title || ' did not reach its target', p_listing_id, '{}'::jsonb);
    insert into public.notifications (user_id, title, body, href)
    values (r.investor_id, 'Raise ended, refunded',
            '"' || v_l.title || '" did not reach its target. ' || r.amount || ' was returned to your wallet.',
            '/listings/' || p_listing_id::text);
    v_count := v_count + 1;
  end loop;

  update public.listings
  set status = 'closed', pool_value = 0, units_sold = 0,
      rejection_reason = 'The funding window ended before the target was reached.'
  where id = p_listing_id;

  insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
  values (p_listing_id, 'refund', v_l.amount_raised, 0, 0, 'Raise expired, investors refunded');

  return v_count;
end;
$$;

-- Lets only one open tab (or cron) run a tick within the minimum gap.
create or replace function public.sim_acquire_tick(p_min_gap_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.sim_state
  set last_tick_at = now()
  where id = 1
    and enabled
    and (last_tick_at is null or last_tick_at < now() - make_interval(secs => p_min_gap_seconds));
  return found;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'apply_profit(uuid, numeric, boolean)',
    'create_disbursement_request(uuid, uuid, numeric, text, text, text, text, integer)',
    'sim_cast_vote(uuid, uuid, public.vote_choice)',
    'settle_listing(uuid)',
    'expire_unfilled_listing(uuid)',
    'sim_acquire_tick(integer)'
  ]
  loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;


-- Clover admin platform: suspension, reviews, project limits and the live event stream.
-- Run AFTER 2-simulation.sql. Safe to run more than once.

-- Clover admin platform: suspension, reviews, platform settings and the event stream.
-- Safe to run more than once.

-- ─────────────────────────────────────────────────────────────────────────────
-- Suspension
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.profiles
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_reason text;

create or replace function public.guard_suspended()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := nullif(to_jsonb(new) ->> tg_argv[0], '')::uuid;
begin
  if v_uid is not null and exists (
    select 1 from public.profiles p where p.id = v_uid and p.suspended_at is not null
  ) then
    raise exception 'This account is suspended. Contact support.';
  end if;
  return new;
end;
$$;

drop trigger if exists investments_suspended on public.investments;
create trigger investments_suspended before insert on public.investments
  for each row execute function public.guard_suspended('investor_id');
drop trigger if exists offers_suspended on public.offers;
create trigger offers_suspended before insert on public.offers
  for each row execute function public.guard_suspended('investor_id');
drop trigger if exists votes_suspended on public.disbursement_votes;
create trigger votes_suspended before insert on public.disbursement_votes
  for each row execute function public.guard_suspended('investor_id');
drop trigger if exists listings_suspended on public.listings;
create trigger listings_suspended before insert on public.listings
  for each row execute function public.guard_suspended('farmer_id');
drop trigger if exists requests_suspended on public.disbursement_requests;
create trigger requests_suspended before insert on public.disbursement_requests
  for each row execute function public.guard_suspended('farmer_id');

create or replace function public.admin_set_suspended(p_user_id uuid, p_suspended boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
begin
  if not public.is_admin() then
    raise exception 'Only admins can suspend accounts';
  end if;
  select role into v_role from public.profiles where id = p_user_id;
  if not found then
    raise exception 'User not found';
  end if;
  if v_role = 'admin' then
    raise exception 'Admin accounts cannot be suspended';
  end if;

  update public.profiles
  set suspended_at = case when p_suspended then now() else null end,
      suspended_reason = case when p_suspended then nullif(trim(coalesce(p_reason, '')), '') else null end
  where id = p_user_id;

  insert into public.notifications (user_id, title, body, href)
  values (
    p_user_id,
    case when p_suspended then 'Account suspended' else 'Account restored' end,
    case when p_suspended
      then 'Your account was suspended. ' || coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Contact support for details.')
      else 'Your account was restored. You can use Clover again.'
    end,
    '/dashboard'
  );
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Platform settings (one row)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  min_runtime_minutes integer not null default 5 check (min_runtime_minutes >= 1),
  max_runtime_minutes integer not null default 1440,
  min_funding_minutes integer not null default 10 check (min_funding_minutes >= 1),
  max_funding_minutes integer not null default 120,
  updated_at timestamptz not null default now(),
  check (max_runtime_minutes >= min_runtime_minutes),
  check (max_funding_minutes >= min_funding_minutes)
);
insert into public.platform_settings (id) values (1) on conflict (id) do nothing;

alter table public.platform_settings enable row level security;
drop policy if exists "settings_read" on public.platform_settings;
create policy "settings_read" on public.platform_settings for select to authenticated using (true);
drop policy if exists "settings_admin_write" on public.platform_settings;
create policy "settings_admin_write" on public.platform_settings for update using (public.is_admin()) with check (public.is_admin());

-- Every new project must respect the duration limits. The raise window defaults to the maximum.
create or replace function public.enforce_listing_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.platform_settings;
begin
  select * into s from public.platform_settings where id = 1;
  if found and (new.duration_minutes < s.min_runtime_minutes or new.duration_minutes > s.max_runtime_minutes) then
    raise exception 'Project duration must be between % and % minutes', s.min_runtime_minutes, s.max_runtime_minutes;
  end if;
  return new;
end;
$$;

drop trigger if exists listings_limits on public.listings;
create trigger listings_limits before insert on public.listings
  for each row execute function public.enforce_listing_limits();

create or replace function public.listings_set_windows()
returns trigger
language plpgsql
as $$
declare
  v_minutes integer;
begin
  if new.status = 'active' and new.funding_ends_at is null then
    select max_funding_minutes into v_minutes from public.platform_settings where id = 1;
    new.funding_ends_at := now() + make_interval(mins => coalesce(v_minutes, 60));
  end if;
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Reviews
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewer_role public.user_role not null,
  phase text not null check (phase in ('during', 'after')),
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, reviewer_id, phase)
);
create index if not exists reviews_listing_idx on public.reviews(listing_id, created_at desc);

alter table public.reviews enable row level security;
drop policy if exists "reviews_read" on public.reviews;
create policy "reviews_read" on public.reviews for select to authenticated using (true);

drop trigger if exists reviews_suspended on public.reviews;
create trigger reviews_suspended before insert on public.reviews
  for each row execute function public.guard_suspended('reviewer_id');

-- Investors review while they are invested ("during") and after the project matures ("after").
-- The farmer can rate their own project's run in the same two phases.
create or replace function public.submit_review(p_listing_id uuid, p_rating integer, p_comment text default null)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_role public.user_role;
  v_phase text;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Choose a rating from 1 to 5';
  end if;
  if p_comment is not null and length(p_comment) > 1000 then
    raise exception 'Keep the comment under 1000 characters';
  end if;

  select * into v_l from public.listings l where l.id = p_listing_id;
  if not found then
    raise exception 'Project not found';
  end if;

  if v_l.farmer_id = auth.uid() then
    v_role := 'farmer';
  elsif exists (
    select 1 from public.investments i
    where i.listing_id = p_listing_id and i.investor_id = auth.uid() and i.status <> 'cancelled'
  ) then
    v_role := 'investor';
  else
    raise exception 'Only investors in this project and its farmer can review it';
  end if;

  if v_l.status = 'matured' then
    v_phase := 'after';
  elsif v_l.status in ('active', 'in_progress', 'funded') then
    v_phase := 'during';
  else
    raise exception 'This project cannot be reviewed right now';
  end if;

  insert into public.reviews (listing_id, reviewer_id, reviewer_role, phase, rating, comment)
  values (p_listing_id, auth.uid(), v_role, v_phase, p_rating, nullif(trim(coalesce(p_comment, '')), ''))
  on conflict (listing_id, reviewer_id, phase) do update
    set rating = excluded.rating, comment = excluded.comment, updated_at = now()
  returning id into v_id;

  return v_id;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Admin project controls
-- ─────────────────────────────────────────────────────────────────────────────
-- Ends a project early: a raise in progress is refunded, a running project is settled now.
create or replace function public.admin_close_listing(p_listing_id uuid, p_reason text default null)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
begin
  if not public.is_admin() then
    raise exception 'Only admins can close projects';
  end if;
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found then
    raise exception 'Project not found';
  end if;

  if v_l.status = 'active' then
    update public.listings set funding_ends_at = now() - interval '1 second' where id = p_listing_id;
    perform public.expire_unfilled_listing(p_listing_id);
  elsif v_l.status = 'in_progress' then
    update public.listings set matures_at = now() - interval '1 second' where id = p_listing_id;
    perform public.settle_listing(p_listing_id);
  elsif v_l.status in ('pending_review', 'draft') then
    update public.listings set status = 'closed' where id = p_listing_id;
  else
    raise exception 'This project is already %', v_l.status;
  end if;

  if nullif(trim(coalesce(p_reason, '')), '') is not null then
    update public.listings set rejection_reason = trim(p_reason) where id = p_listing_id;
  end if;
  return (select status::text from public.listings where id = p_listing_id);
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Event stream. Triggers record what happens; the admin feed shows it live.
-- Logging never blocks the action that caused it.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.platform_events (
  id bigserial primary key,
  kind text not null,
  actor_id uuid,
  target_type text,
  target_id text,
  summary text not null,
  meta jsonb not null default '{}'::jsonb,
  is_bot boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists platform_events_created_idx on public.platform_events(created_at desc);
create index if not exists platform_events_kind_idx on public.platform_events(kind, created_at desc);

alter table public.platform_events enable row level security;
drop policy if exists "events_admin_read" on public.platform_events;
create policy "events_admin_read" on public.platform_events for select using (public.is_admin());

create or replace function public.ev(
  p_kind text, p_actor uuid, p_type text, p_target text, p_summary text, p_meta jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.platform_events (kind, actor_id, target_type, target_id, summary, meta, is_bot)
  values (
    p_kind, p_actor, p_type, p_target, p_summary, coalesce(p_meta, '{}'::jsonb),
    coalesce((select lower(email) like '%@demo.clover.app' from public.profiles where id = p_actor), false)
  );
exception when others then
  null;
end;
$$;

create or replace function public.person_name(p_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select full_name from public.profiles where id = p_id), 'Someone');
$$;

create or replace function public.trg_ev_profiles()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.ev('user.signup', new.id, 'user', new.id::text,
      new.full_name || ' joined as ' || new.role::text, jsonb_build_object('role', new.role));
  else
    if new.suspended_at is distinct from old.suspended_at then
      perform public.ev(case when new.suspended_at is null then 'user.reinstated' else 'user.suspended' end,
        new.id, 'user', new.id::text,
        new.full_name || case when new.suspended_at is null then ' was reinstated' else ' was suspended' end,
        jsonb_build_object('reason', new.suspended_reason));
    end if;
    if new.kyc_status is distinct from old.kyc_status then
      perform public.ev('user.kyc', new.id, 'user', new.id::text,
        new.full_name || ' KYC is now ' || new.kyc_status::text, jsonb_build_object('status', new.kyc_status));
    end if;
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_listings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.ev('listing.created', new.farmer_id, 'listing', new.id::text,
      '"' || new.title || '" was listed (' || new.funding_model::text || ', ' || new.amount_requested || ')',
      jsonb_build_object('model', new.funding_model, 'amount', new.amount_requested));
  elsif new.status is distinct from old.status then
    perform public.ev('listing.' || new.status::text, new.farmer_id, 'listing', new.id::text,
      '"' || new.title || '" moved from ' || old.status::text || ' to ' || new.status::text,
      jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_investments()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ev('investment.created', new.investor_id, 'listing', new.listing_id::text,
    public.person_name(new.investor_id) || ' invested ' || new.amount || ' in "' ||
      coalesce((select title from public.listings where id = new.listing_id), 'a project') || '"',
    jsonb_build_object('amount', new.amount, 'units', new.units));
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_requests()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.ev('funds.requested', new.farmer_id, 'request', new.id::text,
      public.person_name(new.farmer_id) || ' asked investors for ' || new.amount,
      jsonb_build_object('amount', new.amount, 'listing_id', new.listing_id));
  elsif new.status is distinct from old.status then
    perform public.ev('funds.' || new.status::text, new.farmer_id, 'request', new.id::text,
      'A funding request for ' || new.amount || ' was ' ||
        case when new.status::text = 'disbursed' then 'approved and paid out' else new.status::text end,
      jsonb_build_object('amount', new.amount, 'listing_id', new.listing_id));
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_votes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ev('vote.cast', new.investor_id, 'request', new.request_id::text,
    public.person_name(new.investor_id) || ' voted to ' || new.vote::text,
    jsonb_build_object('vote', new.vote));
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_disputes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.ev('dispute.opened', new.raised_by, 'dispute', new.id::text,
      public.person_name(new.raised_by) || ' opened a dispute: ' || new.subject, '{}'::jsonb);
  elsif new.status is distinct from old.status then
    perform public.ev('dispute.' || new.status::text, new.raised_by, 'dispute', new.id::text,
      'Dispute "' || new.subject || '" is now ' || new.status::text, '{}'::jsonb);
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_reviews()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ev('review.created', new.reviewer_id, 'listing', new.listing_id::text,
    public.person_name(new.reviewer_id) || ' rated "' ||
      coalesce((select title from public.listings where id = new.listing_id), 'a project') || '" ' || new.rating || '/5',
    jsonb_build_object('rating', new.rating, 'phase', new.phase));
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_offers()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.ev('offer.created', new.investor_id, 'offer', new.id::text,
      public.person_name(new.investor_id) || ' offered ' || new.amount || ' on "' ||
        coalesce((select title from public.listings where id = new.listing_id), 'a project') || '"',
      jsonb_build_object('amount', new.amount));
  elsif new.status is distinct from old.status then
    perform public.ev('offer.' || new.status::text, new.investor_id, 'offer', new.id::text,
      'An offer of ' || new.amount || ' was ' || new.status::text, jsonb_build_object('amount', new.amount));
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_pool()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind <> 'raise' then
    perform public.ev('pool.' || new.kind, null, 'listing', new.listing_id::text,
      coalesce((select title from public.listings where id = new.listing_id), 'A project') || ': ' ||
        coalesce(new.note, new.kind) || ' (' || new.amount || ')',
      jsonb_build_object('amount', new.amount, 'pool_value', new.pool_value_after));
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ev('admin.' || new.action, new.admin_id, new.target_type, new.target_id,
    public.person_name(new.admin_id) || ' ran ' || replace(new.action, '_', ' '), coalesce(new.details, '{}'::jsonb));
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ev('admin.settings', null, 'settings', '1',
    'Project limits set to ' || new.min_runtime_minutes || '-' || new.max_runtime_minutes || ' min runtime, ' ||
      new.min_funding_minutes || '-' || new.max_funding_minutes || ' min raise window', '{}'::jsonb);
  return null;
exception when others then
  return null;
end;
$$;

drop trigger if exists ev_profiles on public.profiles;
create trigger ev_profiles after insert or update on public.profiles for each row execute function public.trg_ev_profiles();
drop trigger if exists ev_listings on public.listings;
create trigger ev_listings after insert or update on public.listings for each row execute function public.trg_ev_listings();
drop trigger if exists ev_investments on public.investments;
create trigger ev_investments after insert on public.investments for each row execute function public.trg_ev_investments();
drop trigger if exists ev_requests on public.disbursement_requests;
create trigger ev_requests after insert or update on public.disbursement_requests for each row execute function public.trg_ev_requests();
drop trigger if exists ev_votes on public.disbursement_votes;
create trigger ev_votes after insert on public.disbursement_votes for each row execute function public.trg_ev_votes();
drop trigger if exists ev_disputes on public.disputes;
create trigger ev_disputes after insert or update on public.disputes for each row execute function public.trg_ev_disputes();
drop trigger if exists ev_reviews on public.reviews;
create trigger ev_reviews after insert on public.reviews for each row execute function public.trg_ev_reviews();
drop trigger if exists ev_offers on public.offers;
create trigger ev_offers after insert or update on public.offers for each row execute function public.trg_ev_offers();
drop trigger if exists ev_pool on public.pool_events;
create trigger ev_pool after insert on public.pool_events for each row execute function public.trg_ev_pool();
drop trigger if exists ev_audit on public.admin_audit_log;
create trigger ev_audit after insert on public.admin_audit_log for each row execute function public.trg_ev_audit();
drop trigger if exists ev_settings on public.platform_settings;
create trigger ev_settings after update on public.platform_settings for each row execute function public.trg_ev_settings();

-- Live updates for the admin feed.
do $$
declare t text;
begin
  foreach t in array array['platform_events', 'reviews', 'profiles']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then null;
    end;
  end loop;
end $$;

-- Only the app (service role) and signed-in admins call these.
revoke execute on function public.ev(text, uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.ev(text, uuid, text, text, text, jsonb) to service_role;
revoke execute on function public.admin_set_suspended(uuid, boolean, text) from public, anon;
revoke execute on function public.admin_close_listing(uuid, text) from public, anon;
grant execute on function public.admin_set_suspended(uuid, boolean, text) to authenticated, service_role;
grant execute on function public.admin_close_listing(uuid, text) to authenticated, service_role;
grant execute on function public.submit_review(uuid, integer, text) to authenticated, service_role;

-- Clover autopilot: per-investor limit, faster default limits, a clean start from zero, and database housekeeping.
-- Run AFTER 4-admin-platform.sql. Safe to run more than once.

-- Clover autopilot: per-investor limit, faster default limits, a clean start from zero,
-- and database-side housekeeping that keeps the trade cycle moving without the app.
-- Run after 4-admin-platform.sql. Safe to run more than once.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Faster default limits and a limit on how much one investor can hold
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.platform_settings
  add column if not exists max_investor_share_pct numeric(5, 2) not null default 40
    check (max_investor_share_pct > 0 and max_investor_share_pct <= 100);

alter table public.platform_settings alter column min_runtime_minutes set default 2;
alter table public.platform_settings alter column max_runtime_minutes set default 60;
alter table public.platform_settings alter column min_funding_minutes set default 3;
alter table public.platform_settings alter column max_funding_minutes set default 20;

-- Only moves the old defaults. Limits an admin already changed are left alone.
update public.platform_settings
set min_runtime_minutes = 2,
    max_runtime_minutes = 60,
    min_funding_minutes = 3,
    max_funding_minutes = 20
where id = 1
  and min_runtime_minutes = 5
  and max_runtime_minutes = 1440
  and min_funding_minutes = 10
  and max_funding_minutes = 120;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. One investor can no longer fill a whole raise
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.apply_investment(
  p_listing_id uuid,
  p_investor_id uuid,
  p_amount numeric,
  p_debit boolean default true
)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_remaining numeric;
  v_amt numeric;
  v_units numeric;
  v_bal numeric;
  v_full boolean;
  v_pool numeric;
  v_sold numeric;
  v_pct numeric;
  v_cap numeric;
  v_have numeric;
  v_allow numeric;
begin
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found then
    raise exception 'Opportunity not found';
  end if;
  if v_l.status <> 'active' then
    raise exception 'This opportunity is not open for investment';
  end if;
  if v_l.farmer_id = p_investor_id then
    raise exception 'You cannot invest in your own opportunity';
  end if;

  v_remaining := v_l.amount_requested - v_l.amount_raised;
  v_amt := least(round(p_amount, 2), v_remaining);
  if v_amt <= 0 then
    raise exception 'This opportunity is already fully funded';
  end if;

  -- One investor can hold at most a set share of the ask, so every raise needs several investors.
  select coalesce(max_investor_share_pct, 100) into v_pct from public.platform_settings where id = 1;
  v_pct := coalesce(v_pct, 100);
  v_cap := round(v_l.amount_requested * v_pct / 100, 2);
  select coalesce(sum(i.amount), 0) into v_have
  from public.investments i
  where i.listing_id = p_listing_id and i.investor_id = p_investor_id and i.status <> 'cancelled';
  v_allow := greatest(v_cap - v_have, 0);
  if v_pct < 100 and v_amt > v_allow + 0.005 then
    if v_allow <= 0 then
      raise exception 'Investor limit reached: one investor can hold at most % percent of a project (%).', v_pct, v_cap;
    end if;
    raise exception 'Investor limit: one investor can hold at most % percent of a project. You can add up to % more.', v_pct, v_allow;
  end if;

  if p_debit then
    select balance into v_bal from public.wallets w where w.user_id = p_investor_id for update;
    if v_bal is null or v_bal < v_amt then
      raise exception 'Insufficient wallet balance. Fund your wallet first.';
    end if;
    update public.wallets set balance = balance - v_amt where user_id = p_investor_id;
  end if;

  update public.wallets set escrow_balance = escrow_balance + v_amt where user_id = v_l.farmer_id;

  v_units := round(v_amt / v_l.share_price, 4);
  insert into public.investments (listing_id, investor_id, amount, units, unit_price)
  values (p_listing_id, p_investor_id, v_amt, v_units, v_l.share_price)
  on conflict (listing_id, investor_id) do update
    set amount = public.investments.amount + excluded.amount,
        units = public.investments.units + excluded.units,
        status = 'active';

  v_full := v_l.amount_raised + v_amt >= v_l.amount_requested;

  update public.listings
  set amount_raised = amount_raised + v_amt,
      units_sold = units_sold + v_units,
      pool_value = pool_value + v_amt,
      status = case when v_full then 'in_progress'::public.listing_status else status end,
      funded_at = case when v_full then now() else funded_at end,
      matures_at = case when v_full then now() + make_interval(mins => duration_minutes) else matures_at end
  where id = p_listing_id
  returning pool_value, units_sold into v_pool, v_sold;

  insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
  values (p_listing_id, 'raise', v_amt, v_pool, case when v_sold > 0 then v_pool / v_sold else 0 end, 'Investment received');

  insert into public.transactions (user_id, type, amount, status, reference, description, listing_id, metadata)
  values (p_investor_id, 'investment', v_amt, 'completed',
          'INV-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
          'Investment in ' || v_l.title, p_listing_id,
          jsonb_build_object('farmer_id', v_l.farmer_id, 'units', v_units));

  insert into public.notifications (user_id, title, body, href)
  values (v_l.farmer_id, 'New investment',
          'An investor put ' || v_amt || ' into "' || v_l.title || '".', '/listings/' || p_listing_id::text);

  if v_full then
    perform public.release_pending_offers(p_listing_id, 'The raise was completed before this offer was accepted.');
    insert into public.notifications (user_id, title, body, href)
    select i.investor_id, 'Project in progress',
           '"' || v_l.title || '" is fully funded. You now have voting rights on how its funds are used.',
           '/listings/' || p_listing_id::text
    from public.investments i where i.listing_id = p_listing_id and i.status = 'active';
    insert into public.notifications (user_id, title, body, href)
    values (v_l.farmer_id, 'Raise complete',
            '"' || v_l.title || '" is fully funded. You can now request funds from investors.',
            '/disbursements');
  end if;

  return v_amt;
end;
$$;

revoke execute on function public.apply_investment(uuid, uuid, numeric, boolean) from public, anon, authenticated;
grant execute on function public.apply_investment(uuid, uuid, numeric, boolean) to service_role;

-- Offers over the limit are refused when they are sent or raised, before any money is reserved.
create or replace function public.guard_offer_cap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_l public.listings;
  v_pct numeric;
  v_have numeric;
  v_allow numeric;
begin
  if tg_op = 'UPDATE' and new.amount is not distinct from old.amount then
    return new;
  end if;
  select * into v_l from public.listings where id = new.listing_id;
  if not found then
    return new;
  end if;
  select coalesce(max_investor_share_pct, 100) into v_pct from public.platform_settings where id = 1;
  v_pct := coalesce(v_pct, 100);
  if v_pct >= 100 then
    return new;
  end if;
  select coalesce(sum(i.amount), 0) into v_have
  from public.investments i
  where i.listing_id = new.listing_id and i.investor_id = new.investor_id and i.status <> 'cancelled';
  v_allow := greatest(round(v_l.amount_requested * v_pct / 100, 2) - v_have, 0);
  if new.amount > v_allow + 0.005 then
    raise exception 'Investor limit: one investor can hold at most % percent of a project. This offer can be at most %.', v_pct, v_allow;
  end if;
  return new;
end;
$$;

drop trigger if exists offers_cap on public.offers;
create trigger offers_cap before insert or update on public.offers
  for each row execute function public.guard_offer_cap();

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Everything starts from zero
-- Raises that were seeded with made-up progress are reset to what investors really put in.
-- ─────────────────────────────────────────────────────────────────────────────
update public.listings l
set amount_raised = s.amt,
    pool_value = s.amt,
    units_sold = s.units
from (
  select l2.id,
         coalesce(sum(i.amount) filter (where i.status <> 'cancelled'), 0) as amt,
         coalesce(sum(i.units) filter (where i.status <> 'cancelled'), 0) as units
  from public.listings l2
  left join public.investments i on i.listing_id = l2.id
  where l2.status = 'active'
  group by l2.id
) s
where l.id = s.id
  and l.status = 'active'
  and (l.amount_raised <> s.amt or l.pool_value <> s.amt or l.units_sold <> s.units);

-- Open raises with nobody in them get a fresh window, so bots have time to fill them.
update public.listings
set funding_ends_at = now() + make_interval(mins => coalesce((select max_funding_minutes from public.platform_settings where id = 1), 20))
where status = 'active'
  and amount_raised = 0
  and (funding_ends_at is null or funding_ends_at < now() + interval '1 minute');

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Housekeeping inside the database
-- Closes votes, settles matured projects and refunds raises that ran out of time,
-- even when nobody has the app open.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.sim_housekeeping()
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  r record;
  v_done integer := 0;
begin
  if not coalesce((select enabled from public.sim_state where id = 1), true) then
    return 0;
  end if;

  for r in select id from public.disbursement_requests where status = 'pending' and voting_ends_at <= now() loop
    begin
      perform public.finalize_disbursement(r.id);
      v_done := v_done + 1;
    exception when others then null;
    end;
  end loop;

  for r in select id from public.listings where status = 'in_progress' and matures_at <= now() loop
    begin
      perform public.settle_listing(r.id);
      v_done := v_done + 1;
    exception when others then null;
    end;
  end loop;

  for r in select id from public.listings where status = 'active' and funding_ends_at <= now() loop
    begin
      perform public.expire_unfilled_listing(r.id);
      v_done := v_done + 1;
    exception when others then null;
    end;
  end loop;

  return v_done;
end;
$$;

revoke execute on function public.sim_housekeeping() from public, anon, authenticated;
grant execute on function public.sim_housekeeping() to service_role;

-- Runs every minute when the pg_cron extension is available (Supabase: Database > Extensions).
-- If it is not available this does nothing, and the app's own autopilot covers the same work.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'clover-housekeeping';
    perform cron.schedule('clover-housekeeping', '* * * * *', 'select public.sim_housekeeping()');
  end if;
exception when others then
  raise notice 'pg_cron is not enabled, skipping the scheduled housekeeping job.';
end $$;

-- Clover messenger and root-admin lock: chat messages in a negotiation, and admin accounts only from Supabase.
-- Run AFTER 6-autopilot.sql. Safe to run more than once.

-- Clover messenger and root-admin lock.
-- 1. Plain chat messages inside a negotiation, so people can talk without changing the terms.
-- 2. Only Supabase (the SQL editor or the service role) can create an admin account.
-- Safe to run more than once.

create or replace function public.send_offer_message(p_offer_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_offer public.offers;
  v_title text;
  v_id uuid;
  v_other uuid;
  v_text text := trim(coalesce(p_body, ''));
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid() and p.suspended_at is not null) then
    raise exception 'This account is suspended. Contact support.';
  end if;
  if length(v_text) < 1 then
    raise exception 'Write a message first';
  end if;
  if length(v_text) > 1000 then
    raise exception 'Messages can be at most 1000 characters';
  end if;

  select * into v_offer from public.offers o where o.id = p_offer_id;
  if not found then
    raise exception 'Conversation not found';
  end if;
  if auth.uid() not in (v_offer.investor_id, v_offer.farmer_id) then
    raise exception 'You are not part of this conversation';
  end if;
  if v_offer.status = 'rejected' then
    raise exception 'This negotiation is closed';
  end if;

  insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
  values (p_offer_id, auth.uid(), v_text, '{}'::jsonb)
  returning id into v_id;

  -- Keeps the conversation at the top of both inboxes. The terms and who proposed them do not change.
  update public.offers set latest_message = v_text where id = p_offer_id;

  v_other := case when auth.uid() = v_offer.investor_id then v_offer.farmer_id else v_offer.investor_id end;
  select title into v_title from public.listings where id = v_offer.listing_id;
  insert into public.notifications (user_id, title, body, href)
  values (v_other, 'New message', left(v_text, 120) || ' (' || coalesce(v_title, 'opportunity') || ')', '/messages/' || p_offer_id::text);

  return v_id;
end;
$$;

grant execute on function public.send_offer_message(uuid, text) to authenticated;

-- Profile changes that need the KYC flow are blocked for signed-in users. Work done by Supabase itself
-- (the SQL editor, or the server with the service key) has no signed-in user and is allowed. That is what
-- lets the root admin be set up with a single SQL statement.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() and (
    new.role <> old.role
    or new.email <> old.email
    or new.kyc_status <> old.kyc_status
    or new.kyc_reviewed_at is distinct from old.kyc_reviewed_at
    or new.bank_account_number is distinct from old.bank_account_number
    or new.id_number is distinct from old.id_number
  ) then
    raise exception 'Use the KYC flow to change protected profile fields';
  end if;
  return new;
end;
$$;

-- Admin accounts are created in Supabase only. Nobody can promote themselves or anyone else from the app.
create or replace function public.guard_admin_role()
returns trigger
language plpgsql
as $$
begin
  if new.role = 'admin'
     and (tg_op = 'INSERT' or old.role is distinct from 'admin')
     and auth.uid() is not null then
    raise exception 'Admin accounts can only be set up in Supabase.';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_admin_guard on public.profiles;
create trigger profiles_admin_guard
  before insert or update of role on public.profiles
  for each row execute function public.guard_admin_role();

-- Live updates for conversations.
do $$
declare t text;
begin
  foreach t in array array['offers', 'offer_messages']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then null;
    end;
  end loop;
end $$;

-- Clover stake ledger and 10-minute raise window: equity stakes, window closes into in-progress, equity payouts, demo cleanup.
-- Run AFTER 7-messenger-root-admin.sql. Safe to run more than once.

-- Clover stake ledger and the 10-minute raise window.
--  * Equity listings sell a stake. Every investment records the stake it bought, and the listing tracks the stake left.
--  * An equity investor is paid back their money plus the stake percentage of it when the project completes.
--  * Every raise has a funding window. When it closes with money raised the project starts with what was raised;
--    with nothing raised it closes.
--  * Demo seed listings are removed so every number comes from real activity.
-- Safe to run more than once. Run after 7-messenger-root-admin.sql.

alter table public.listings
  add column if not exists stake_sold numeric(7, 3) not null default 0,
  add column if not exists raise_closed_at timestamptz;

alter table public.investments
  add column if not exists stake_pct numeric(7, 3);

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Faster limits: 10 minute windows, projects under 10 minutes
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.platform_settings alter column min_runtime_minutes set default 2;
alter table public.platform_settings alter column max_runtime_minutes set default 9;
alter table public.platform_settings alter column min_funding_minutes set default 10;
alter table public.platform_settings alter column max_funding_minutes set default 10;

update public.platform_settings
set min_runtime_minutes = 2, max_runtime_minutes = 9, min_funding_minutes = 10, max_funding_minutes = 10
where id = 1;

-- One investor may hold up to 60% of what is for sale, so every raise still needs at least two investors.
alter table public.platform_settings alter column max_investor_share_pct set default 60;
update public.platform_settings set max_investor_share_pct = 60 where id = 1 and max_investor_share_pct = 40;

-- Listings still raising get a window of at most 10 minutes from now.
update public.listings
set funding_ends_at = now() + interval '10 minutes'
where status = 'active' and (funding_ends_at is null or funding_ends_at > now() + interval '10 minutes');

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Backfill stakes for equity investments that already exist
-- ─────────────────────────────────────────────────────────────────────────────
update public.investments i
set stake_pct = round(i.amount / l.amount_requested * l.equity_offered, 3)
from public.listings l
where l.id = i.listing_id and l.funding_model = 'equity' and l.equity_offered is not null
  and l.amount_requested > 0 and i.stake_pct is null;

update public.listings l
set stake_sold = coalesce((select sum(i.stake_pct) from public.investments i
                           where i.listing_id = l.id and i.status <> 'cancelled'), 0)
where l.funding_model = 'equity';

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. The one place an investment is created, now with stakes
-- ─────────────────────────────────────────────────────────────────────────────
drop function if exists public.apply_investment(uuid, uuid, numeric, boolean);

create or replace function public.apply_investment(
  p_listing_id uuid,
  p_investor_id uuid,
  p_amount numeric,
  p_debit boolean default true,
  p_stake numeric default null
)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_remaining numeric;
  v_amt numeric;
  v_units numeric;
  v_bal numeric;
  v_full boolean;
  v_pool numeric;
  v_sold numeric;
  v_pct numeric;
  v_cap numeric;
  v_have numeric;
  v_allow numeric;
  v_equity boolean;
  v_e numeric;
  v_stake_left numeric;
  v_stake numeric := null;
  v_stake_done boolean := false;
begin
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found then
    raise exception 'Opportunity not found';
  end if;
  if v_l.status <> 'active' then
    raise exception 'This opportunity is not open for investment';
  end if;
  if v_l.farmer_id = p_investor_id then
    raise exception 'You cannot invest in your own opportunity';
  end if;

  v_remaining := v_l.amount_requested - v_l.amount_raised;
  v_amt := least(round(p_amount, 2), v_remaining);

  v_equity := v_l.funding_model = 'equity';
  if v_equity then
    v_e := coalesce(v_l.equity_offered, 0);
    if v_e <= 0 then
      raise exception 'This equity opportunity has no stake set';
    end if;
    v_stake_left := greatest(v_e - v_l.stake_sold, 0);
    if v_stake_left <= 0.0005 then
      raise exception 'All of the stake on offer has been sold';
    end if;
    if p_stake is null then
      -- A straight investment buys the stake in proportion to the ask. It can never exceed the stake left.
      v_amt := least(v_amt, round(v_stake_left / v_e * v_l.amount_requested, 2));
      v_stake := round(v_amt / v_l.amount_requested * v_e, 3);
    else
      v_stake := round(p_stake, 3);
      if v_stake <= 0 then
        raise exception 'The stake must be above zero';
      end if;
      if v_stake > v_stake_left + 0.0005 then
        raise exception 'Only % percent of the stake is left to sell', v_stake_left;
      end if;
    end if;
    v_stake_done := (v_l.stake_sold + v_stake) >= v_e - 0.0005;
  end if;

  if v_amt <= 0 then
    raise exception 'This opportunity is already fully funded';
  end if;

  -- One investor can hold at most a set share of the ask, so every raise needs several investors.
  select coalesce(max_investor_share_pct, 100) into v_pct from public.platform_settings where id = 1;
  v_pct := coalesce(v_pct, 100);
  v_cap := round(v_l.amount_requested * v_pct / 100, 2);
  select coalesce(sum(i.amount), 0) into v_have
  from public.investments i
  where i.listing_id = p_listing_id and i.investor_id = p_investor_id and i.status <> 'cancelled';
  v_allow := greatest(v_cap - v_have, 0);
  if v_pct < 100 and v_amt > v_allow + 0.005 then
    if v_allow <= 0 then
      raise exception 'Investor limit reached: one investor can hold at most % percent of what is for sale (%).', v_pct, v_cap;
    end if;
    raise exception 'Investor limit: one investor can hold at most % percent of what is for sale. You can add up to % more.', v_pct, v_allow;
  end if;

  if p_debit then
    select balance into v_bal from public.wallets w where w.user_id = p_investor_id for update;
    if v_bal is null or v_bal < v_amt then
      raise exception 'Insufficient wallet balance. Fund your wallet first.';
    end if;
    update public.wallets set balance = balance - v_amt where user_id = p_investor_id;
  end if;

  update public.wallets set escrow_balance = escrow_balance + v_amt where user_id = v_l.farmer_id;

  v_units := round(v_amt / v_l.share_price, 4);
  insert into public.investments (listing_id, investor_id, amount, units, unit_price, stake_pct)
  values (p_listing_id, p_investor_id, v_amt, v_units, v_l.share_price, v_stake)
  on conflict (listing_id, investor_id) do update
    set amount = public.investments.amount + excluded.amount,
        units = public.investments.units + excluded.units,
        stake_pct = case when excluded.stake_pct is null then public.investments.stake_pct
                         else coalesce(public.investments.stake_pct, 0) + excluded.stake_pct end,
        status = 'active';

  v_full := (v_l.amount_raised + v_amt >= v_l.amount_requested - 0.005) or v_stake_done;

  update public.listings
  set amount_raised = amount_raised + v_amt,
      units_sold = units_sold + v_units,
      pool_value = pool_value + v_amt,
      stake_sold = stake_sold + coalesce(v_stake, 0),
      status = case when v_full then 'in_progress'::public.listing_status else status end,
      funded_at = case when v_full then now() else funded_at end,
      raise_closed_at = case when v_full then now() else raise_closed_at end,
      matures_at = case when v_full then now() + make_interval(mins => duration_minutes) else matures_at end
  where id = p_listing_id
  returning pool_value, units_sold into v_pool, v_sold;

  insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
  values (p_listing_id, 'raise', v_amt, v_pool, case when v_sold > 0 then v_pool / v_sold else 0 end,
          case when v_stake is not null then 'Investment received for a ' || v_stake || '% stake' else 'Investment received' end);

  insert into public.transactions (user_id, type, amount, status, reference, description, listing_id, metadata)
  values (p_investor_id, 'investment', v_amt, 'completed',
          'INV-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
          'Investment in ' || v_l.title, p_listing_id,
          jsonb_build_object('farmer_id', v_l.farmer_id, 'units', v_units, 'stake_pct', v_stake));

  insert into public.notifications (user_id, title, body, href)
  values (v_l.farmer_id, 'New investment',
          'An investor put ' || v_amt || ' into "' || v_l.title || '"'
            || case when v_stake is not null then ' for a ' || v_stake || '% stake.' else '.' end,
          '/listings/' || p_listing_id::text);

  if v_full then
    perform public.release_pending_offers(p_listing_id, 'The raise was completed before this offer was accepted.');
    insert into public.notifications (user_id, title, body, href)
    select i.investor_id, 'Project in progress',
           '"' || v_l.title || '" is fully funded. You now have voting rights on how its funds are used.',
           '/listings/' || p_listing_id::text
    from public.investments i where i.listing_id = p_listing_id and i.status = 'active';
    insert into public.notifications (user_id, title, body, href)
    values (v_l.farmer_id, 'Raise complete',
            '"' || v_l.title || '" is fully funded. You can now request funds from investors.',
            '/disbursements');
  end if;

  return v_amt;
end;
$$;

revoke execute on function public.apply_investment(uuid, uuid, numeric, boolean, numeric) from public, anon, authenticated;
grant execute on function public.apply_investment(uuid, uuid, numeric, boolean, numeric) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Offers carry the stake being negotiated
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.respond_offer(
  p_offer_id uuid,
  p_action text,
  p_amount numeric,
  p_equity_offered numeric,
  p_fixed_gain_rate numeric,
  p_duration_months integer,
  p_message text
)
returns public.offer_status
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_offer public.offers;
  v_listing public.listings;
  v_counterparty uuid;
  v_snapshot jsonb;
  v_reserved numeric;
  v_remaining numeric;
  v_new_amount numeric;
  v_diff numeric;
  v_balance numeric;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_offer from public.offers o where o.id = p_offer_id for update;
  if not found then
    raise exception 'Offer not found';
  end if;
  if auth.uid() not in (v_offer.investor_id, v_offer.farmer_id) then
    raise exception 'You are not part of this negotiation';
  end if;
  if v_offer.status not in ('pending', 'countered') then
    raise exception 'This negotiation has already ended';
  end if;

  select * into v_listing from public.listings l where l.id = v_offer.listing_id for update;
  v_counterparty := case when auth.uid() = v_offer.investor_id then v_offer.farmer_id else v_offer.investor_id end;
  v_reserved := coalesce(v_offer.reserved_amount, v_offer.amount);
  v_remaining := v_listing.amount_requested - v_listing.amount_raised;

  if p_action = 'accept' then
    if v_offer.updated_by = auth.uid() then
      raise exception 'Wait for the other party to respond to your latest terms';
    end if;
    if v_listing.status <> 'active' then
      raise exception 'This opportunity is no longer raising funds';
    end if;
    if v_offer.amount > v_remaining then
      raise exception 'This amount is more than the farm still needs (% remaining). Adjust the amount first.', v_remaining;
    end if;

    v_diff := v_offer.amount - v_reserved;
    if v_diff <> 0 then
      select balance into v_balance from public.wallets w where w.user_id = v_offer.investor_id for update;
      if v_diff > 0 and v_balance < v_diff then
        raise exception 'The investor needs % more in their wallet to cover the agreed amount', v_diff;
      end if;
      update public.wallets
      set balance = balance - v_diff,
          escrow_balance = escrow_balance + v_diff,
          mediation_balance = mediation_balance + v_diff
      where user_id = v_offer.investor_id;
    end if;

    update public.offers
    set status = 'accepted', latest_message = coalesce(p_message, latest_message),
        updated_by = auth.uid(), reserved_amount = 0
    where id = p_offer_id;

    -- The reserved money leaves the investor's escrow and goes into the project.
    update public.wallets
    set escrow_balance = greatest(escrow_balance - v_offer.amount, 0),
        mediation_balance = greatest(mediation_balance - v_offer.amount, 0)
    where user_id = v_offer.investor_id;

    perform public.apply_investment(
      v_offer.listing_id, v_offer.investor_id, v_offer.amount, false,
      case when v_listing.funding_model = 'equity' then v_offer.equity_offered else null end
    );

    if p_message is not null and length(trim(p_message)) > 0 then
      insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
      values (p_offer_id, auth.uid(), p_message,
              jsonb_build_object('amount', v_offer.amount, 'status', 'accepted'));
    end if;

    insert into public.notifications (user_id, title, body, href)
    values (v_counterparty, 'Offer accepted',
            'An offer of ' || v_offer.amount || ' on "' || v_listing.title || '" was accepted.',
            '/messages/' || p_offer_id::text);

    return 'accepted';
  end if;

  if p_action = 'reject' then
    update public.offers
    set status = 'rejected', latest_message = coalesce(p_message, latest_message),
        updated_by = auth.uid(), reserved_amount = 0
    where id = p_offer_id;

    update public.wallets
    set balance = balance + v_reserved,
        escrow_balance = greatest(escrow_balance - v_reserved, 0),
        mediation_balance = greatest(mediation_balance - v_reserved, 0)
    where user_id = v_offer.investor_id;

    if p_message is not null and length(trim(p_message)) > 0 then
      insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
      values (p_offer_id, auth.uid(), p_message, jsonb_build_object('status', 'rejected'));
    end if;

    insert into public.notifications (user_id, title, body, href)
    values (v_counterparty, 'Offer rejected',
            'An offer on "' || v_listing.title || '" was rejected and funds were returned.',
            '/messages/' || p_offer_id::text);

    return 'rejected';
  end if;

  if p_action = 'counter' then
    v_new_amount := coalesce(p_amount, v_offer.amount);
    if v_new_amount < 1000 then
      raise exception 'The amount must be at least 1000';
    end if;
    if v_new_amount > v_remaining then
      raise exception 'The farm only needs % more, so the amount cannot be higher', v_remaining;
    end if;
    if p_message is null or length(trim(p_message)) < 2 then
      raise exception 'Include a message with your counter-offer';
    end if;
    if v_listing.funding_model = 'equity'
       and coalesce(p_equity_offered, v_offer.equity_offered, 0) >
           greatest(coalesce(v_listing.equity_offered, 0) - v_listing.stake_sold, 0) + 0.0005 then
      raise exception 'Only % percent of the stake is left to sell',
        greatest(coalesce(v_listing.equity_offered, 0) - v_listing.stake_sold, 0);
    end if;

    if auth.uid() = v_offer.investor_id and v_new_amount <> v_reserved then
      v_diff := v_new_amount - v_reserved;
      select balance into v_balance from public.wallets w where w.user_id = v_offer.investor_id for update;
      if v_diff > 0 and v_balance < v_diff then
        raise exception 'Insufficient wallet balance to raise the offer. Fund your wallet first.';
      end if;
      update public.wallets
      set balance = balance - v_diff,
          escrow_balance = escrow_balance + v_diff,
          mediation_balance = mediation_balance + v_diff
      where user_id = v_offer.investor_id;
      v_reserved := v_new_amount;
    end if;

    update public.offers
    set status = 'countered',
        amount = v_new_amount,
        equity_offered = coalesce(p_equity_offered, equity_offered),
        fixed_gain_rate = coalesce(p_fixed_gain_rate, fixed_gain_rate),
        duration_months = coalesce(p_duration_months, duration_months),
        latest_message = p_message,
        updated_by = auth.uid(),
        reserved_amount = v_reserved
    where id = p_offer_id;

    v_snapshot := jsonb_build_object(
      'amount', v_new_amount,
      'equity_offered', coalesce(p_equity_offered, v_offer.equity_offered),
      'fixed_gain_rate', coalesce(p_fixed_gain_rate, v_offer.fixed_gain_rate),
      'duration_months', coalesce(p_duration_months, v_offer.duration_months),
      'status', 'countered'
    );

    insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
    values (p_offer_id, auth.uid(), p_message, v_snapshot);

    insert into public.notifications (user_id, title, body, href)
    values (v_counterparty, 'Offer adjusted',
            'Terms were adjusted on an offer for "' || v_listing.title || '".',
            '/messages/' || p_offer_id::text);

    return 'countered';
  end if;

  raise exception 'Unknown offer action';
end;
$$;


revoke execute on function public.respond_offer(uuid, text, numeric, numeric, numeric, integer, text) from public, anon;
grant execute on function public.respond_offer(uuid, text, numeric, numeric, numeric, integer, text) to authenticated;

-- An equity offer says how much of the project the investor wants for their amount. A plain offer
-- for part of the ask gets the proportional stake, and no offer can ask for more stake than is left.
create or replace function public.guard_offer_stake()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_l public.listings;
  v_left numeric;
begin
  select * into v_l from public.listings where id = new.listing_id;
  if not found or v_l.funding_model <> 'equity' or coalesce(v_l.equity_offered, 0) <= 0 then
    return new;
  end if;
  v_left := greatest(v_l.equity_offered - v_l.stake_sold, 0);

  if tg_op = 'INSERT' then
    if new.equity_offered is null
       or (new.equity_offered = v_l.equity_offered and new.amount < v_l.amount_requested) then
      new.equity_offered := round(new.amount / v_l.amount_requested * v_l.equity_offered, 3);
    end if;
  elsif new.equity_offered is not distinct from old.equity_offered then
    return new;
  end if;

  if new.equity_offered > v_left + 0.0005 then
    raise exception 'Only % percent of the stake is left to sell', v_left;
  end if;
  return new;
end;
$$;

drop trigger if exists offers_guard_stake on public.offers;
create trigger offers_guard_stake
  before insert or update of equity_offered on public.offers
  for each row execute function public.guard_offer_stake();

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Settlement: equity pays money back plus the stake percentage
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.settle_listing(p_listing_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_paid numeric := 0;
  v_pay numeric;
  v_nav numeric;
  v_health numeric;
  v_stake numeric;
  r record;
begin
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found or v_l.status <> 'in_progress' or v_l.matures_at is null or now() < v_l.matures_at then
    return 0;
  end if;

  update public.disbursement_requests set status = 'rejected'
  where listing_id = p_listing_id and status = 'pending';

  v_nav := case when v_l.units_sold > 0 then v_l.pool_value / v_l.units_sold else 0 end;
  -- How healthy the pool is: below 1 after spending, above 1 after profit.
  v_health := case when v_l.amount_raised > 0 then greatest(v_l.pool_value, 0) / v_l.amount_raised else 0 end;

  for r in
    select i.id, i.investor_id, i.amount, i.units, i.stake_pct from public.investments i
    where i.listing_id = p_listing_id and i.status = 'active'
  loop
    if v_l.funding_model = 'fixed_gain' then
      v_pay := round(r.amount * (1 + coalesce(v_l.fixed_gain_rate, 0) / 100), 2);
    elsif v_l.funding_model = 'equity' then
      v_stake := coalesce(r.stake_pct,
        case when v_l.amount_requested > 0 then r.amount / v_l.amount_requested * coalesce(v_l.equity_offered, 0) else 0 end);
      v_pay := round(r.amount * (1 + v_stake / 100) * v_health, 2);
    elsif v_l.units_sold > 0 then
      v_pay := round(r.units / v_l.units_sold * v_l.pool_value, 2);
    else
      v_pay := 0;
    end if;

    if v_pay > 0 then
      update public.wallets set balance = balance + v_pay where user_id = r.investor_id;
      insert into public.transactions (user_id, type, amount, status, reference, description, listing_id, metadata)
      values (r.investor_id, 'investment_return', v_pay, 'completed',
              'SET-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
              'Settlement of ' || v_l.title, p_listing_id,
              jsonb_build_object('kind', 'settlement', 'invested', r.amount, 'stake_pct', r.stake_pct));
    end if;
    update public.investments set status = 'completed', settled_amount = v_pay where id = r.id;
    insert into public.notifications (user_id, title, body, href)
    values (r.investor_id, 'Project matured',
            '"' || v_l.title || '" matured. You received ' || v_pay || ' for ' || r.amount || ' invested.',
            '/listings/' || p_listing_id::text);
    v_paid := v_paid + v_pay;
  end loop;

  -- The pool leaves the farmer's escrow. Anything the investors were not paid goes back to the farmer.
  update public.wallets
  set escrow_balance = greatest(escrow_balance - v_l.pool_value, 0),
      balance = balance + greatest(v_l.pool_value - v_paid, 0)
  where user_id = v_l.farmer_id;

  update public.listings
  set status = 'matured', settled_at = now(), pool_value = 0
  where id = p_listing_id;

  insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
  values (p_listing_id, 'settlement', v_paid, 0, v_nav, 'Project matured and was settled');

  insert into public.notifications (user_id, title, body, href)
  values (v_l.farmer_id, 'Project matured', '"' || v_l.title || '" has matured and investors were paid.',
          '/listings/' || p_listing_id::text);

  return v_paid;
end;
$$;

revoke execute on function public.settle_listing(uuid) from public, anon, authenticated;
grant execute on function public.settle_listing(uuid) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. The funding window closes: start the project with what was raised
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.expire_unfilled_listing(p_listing_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
begin
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found or v_l.status <> 'active' or v_l.funding_ends_at is null or now() < v_l.funding_ends_at then
    return 0;
  end if;

  perform public.release_pending_offers(p_listing_id, 'The funding window closed before this offer was accepted.');

  if v_l.amount_raised > 0 then
    update public.listings
    set status = 'in_progress',
        funded_at = now(),
        raise_closed_at = now(),
        matures_at = now() + make_interval(mins => duration_minutes)
    where id = p_listing_id;

    insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
    values (p_listing_id, 'raise', 0, v_l.pool_value,
            case when v_l.units_sold > 0 then v_l.pool_value / v_l.units_sold else 0 end,
            'Funding window closed with ' || v_l.amount_raised || ' of ' || v_l.amount_requested || ' raised. The project started.');

    insert into public.notifications (user_id, title, body, href)
    select i.investor_id, 'Project in progress',
           'The funding window for "' || v_l.title || '" closed. The project is under way and you can vote on how funds are used.',
           '/listings/' || p_listing_id::text
    from public.investments i where i.listing_id = p_listing_id and i.status = 'active';
    insert into public.notifications (user_id, title, body, href)
    values (v_l.farmer_id, 'Funding window closed',
            '"' || v_l.title || '" raised ' || v_l.amount_raised || '. The project is now in progress.', '/disbursements');
    return 1;
  end if;

  update public.listings
  set status = 'closed', pool_value = 0, units_sold = 0, raise_closed_at = now(),
      rejection_reason = 'The funding window closed with no investment.'
  where id = p_listing_id;
  return 0;
end;
$$;

revoke execute on function public.expire_unfilled_listing(uuid) from public, anon, authenticated;
grant execute on function public.expire_unfilled_listing(uuid) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6b. The activity feed records every investment, including a second one by the same investor
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.trg_ev_investments()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_delta numeric;
begin
  v_delta := case when tg_op = 'INSERT' then new.amount else new.amount - old.amount end;
  if v_delta <= 0 then
    return null;
  end if;
  perform public.ev('investment.created', new.investor_id, 'listing', new.listing_id::text,
    public.person_name(new.investor_id) || ' invested ' || v_delta || ' in "' ||
      coalesce((select title from public.listings where id = new.listing_id), 'a project') || '"',
    jsonb_build_object('amount', v_delta, 'total', new.amount, 'stake_pct', new.stake_pct));
  return null;
exception when others then
  return null;
end;
$$;

drop trigger if exists ev_investments on public.investments;
create trigger ev_investments after insert or update of amount on public.investments
  for each row execute function public.trg_ev_investments();

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. Remove the demo seed listings. Everything on the platform now comes from real activity.
--    Only listings run by the seeded demo farmers, and only when no real investor put money in.
-- ─────────────────────────────────────────────────────────────────────────────
do $$
declare
  r record;
begin
  for r in
    select l.id
    from public.listings l
    join public.profiles p on p.id = l.farmer_id
    where p.email ~* '^(invest|explore)-farmer-[0-9]+@demo\.clover\.app$'
      and not exists (
        select 1 from public.investments i
        join public.profiles ip on ip.id = i.investor_id
        where i.listing_id = l.id and i.status <> 'cancelled' and ip.email !~* '@demo\.clover\.app$'
      )
  loop
    begin
      perform public.release_pending_offers(r.id, 'This demo opportunity was removed.');
      delete from public.listings where id = r.id;
    exception when others then
      raise notice 'Could not remove demo listing %: %', r.id, sqlerrm;
    end;
  end loop;
end $$;

-- Clover unread message counters: the messenger badge and per-conversation unread. Run AFTER 8-stake-ledger.sql. Safe to run more than once.

-- Unread message counters for the messenger icon and the inbox.
-- A conversation is "read" up to the last time its owner opened it. Safe to run more than once.

create table if not exists public.message_reads (
  user_id uuid not null references public.profiles(id) on delete cascade,
  offer_id uuid not null references public.offers(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (user_id, offer_id)
);

alter table public.message_reads enable row level security;
drop policy if exists "message_reads_own" on public.message_reads;
create policy "message_reads_own" on public.message_reads for select using (user_id = auth.uid());

create or replace function public.mark_conversation_read(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  if not exists (
    select 1 from public.offers o
    where o.id = p_offer_id and auth.uid() in (o.investor_id, o.farmer_id)
  ) then
    return;
  end if;
  insert into public.message_reads (user_id, offer_id, last_read_at)
  values (auth.uid(), p_offer_id, now())
  on conflict (user_id, offer_id) do update set last_read_at = now();
end;
$$;

-- Messages sent by the other person since this user last opened the conversation.
create or replace function public.unread_by_conversation()
returns table (offer_id uuid, unread integer)
language sql
stable
security definer
set search_path = public
as $$
  select m.offer_id, count(*)::integer as unread
  from public.offer_messages m
  join public.offers o on o.id = m.offer_id
  left join public.message_reads r on r.offer_id = m.offer_id and r.user_id = auth.uid()
  where auth.uid() in (o.investor_id, o.farmer_id)
    and m.sender_id <> auth.uid()
    and (r.last_read_at is null or m.created_at > r.last_read_at)
  group by m.offer_id;
$$;

create or replace function public.unread_message_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(unread), 0)::integer from public.unread_by_conversation();
$$;

revoke execute on function public.mark_conversation_read(uuid) from public, anon;
revoke execute on function public.unread_by_conversation() from public, anon;
revoke execute on function public.unread_message_count() from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.unread_by_conversation() to authenticated;
grant execute on function public.unread_message_count() to authenticated;
