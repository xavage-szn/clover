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

