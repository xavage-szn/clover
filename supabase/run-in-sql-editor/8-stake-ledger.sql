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
