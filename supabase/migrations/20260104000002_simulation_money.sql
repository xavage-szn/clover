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
