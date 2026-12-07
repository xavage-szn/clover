-- Loans, companies, trading and contracts: part 3 of 6
-- Run the parts of this group in order, one at a time. Wait for 'Success' before the next.

grant execute on function public.sim_offer_loan(uuid, uuid, numeric, numeric, integer, text, text, text, text) to service_role;

-- Simulation: a bot lender and a bot business agree a loan straight away. The negotiation is recorded.
create or replace function public.sim_make_loan(
  p_listing_id uuid,
  p_lender_id uuid,
  p_amount numeric,
  p_rate numeric,
  p_months integer,
  p_bank text,
  p_account text,
  p_account_name text,
  p_ask_rate numeric
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_taken numeric;
  v_offer uuid;
  v_loan uuid;
begin
  select * into v_l from public.listings where id = p_listing_id;
  if not found or v_l.funding_model <> 'fixed_gain' then
    raise exception 'This opportunity is not a loan';
  end if;
  v_taken := public.apply_investment(p_listing_id, p_lender_id, p_amount, true, null);
  insert into public.offers (listing_id, investor_id, farmer_id, amount, fixed_gain_rate, duration_months, status,
                             latest_message, updated_by, reserved_amount, repay_bank_name, repay_account_number, repay_account_name)
  values (p_listing_id, p_lender_id, v_l.farmer_id, v_taken, p_rate, greatest(p_months, 1), 'accepted',
          'Agreed. Funds released.', v_l.farmer_id, 0, p_bank, p_account, p_account_name)
  returning id into v_offer;
  insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
  values (v_offer, p_lender_id,
          'I can lend ' || v_taken || ' at ' || p_rate || '% (you asked for ' || p_ask_rate || '%).',
          jsonb_build_object('amount', v_taken, 'fixed_gain_rate', p_rate, 'status', 'pending')),
         (v_offer, v_l.farmer_id, 'Accepted. Thank you for backing us.',
          jsonb_build_object('amount', v_taken, 'fixed_gain_rate', p_rate, 'status', 'accepted'));
  v_loan := public.start_loan(p_listing_id, v_offer, p_lender_id, v_taken, p_rate, p_months, p_bank, p_account, p_account_name);
  return v_loan;
end;
$$;

revoke execute on function public.sim_make_loan(uuid, uuid, numeric, numeric, integer, text, text, text, numeric) from public, anon, authenticated;

grant execute on function public.sim_make_loan(uuid, uuid, numeric, numeric, integer, text, text, text, numeric) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3b. Accepting a loan offer starts the loan; matured loan projects have nothing left to settle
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

    -- A loan keeps its own rate and repayment account, so each lender gets their own contract.
    if v_listing.funding_model = 'fixed_gain' then
      perform public.start_loan(
        v_offer.listing_id, p_offer_id, v_offer.investor_id, v_offer.amount,
        coalesce(v_offer.fixed_gain_rate, v_listing.fixed_gain_rate, 0), v_offer.duration_months,
        v_offer.repay_bank_name, v_offer.repay_account_number, v_offer.repay_account_name
      );
    end if;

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
