-- Negotiation with real amount changes.
-- Either side can accept, adjust (amount and terms) or reject. The investor's reserved money always
-- follows what has been agreed: it is topped up or released when the amount changes.
-- Also lets the money functions find pgcrypto, which Supabase keeps in the "extensions" schema.

alter table public.offers add column if not exists reserved_amount numeric(14, 2);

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
  -- Until the first adjustment, the reserved money equals the original offer amount.
  v_reserved := coalesce(v_offer.reserved_amount, v_offer.amount);
  v_remaining := v_listing.amount_requested - v_listing.amount_raised;

  if p_action = 'accept' then
    if v_offer.updated_by = auth.uid() then
      raise exception 'Wait for the other party to respond to your latest terms';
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

    update public.wallets
    set mediation_balance = mediation_balance - v_offer.amount
    where user_id = v_offer.investor_id;

    insert into public.investments (listing_id, investor_id, amount)
    values (v_offer.listing_id, v_offer.investor_id, v_offer.amount)
    on conflict (listing_id, investor_id)
    do update set amount = public.investments.amount + excluded.amount;

    update public.listings
    set amount_raised = amount_raised + v_offer.amount,
        status = case
          when amount_raised + v_offer.amount >= amount_requested then 'funded'
          else status
        end
    where id = v_offer.listing_id;

    insert into public.transactions (
      user_id, type, amount, status, reference, description, listing_id, metadata
    )
    values (
      v_offer.investor_id, 'investment', v_offer.amount, 'completed',
      'INV-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
      'Investment in ' || v_listing.title, v_offer.listing_id,
      jsonb_build_object('offer_id', p_offer_id, 'farmer_id', v_offer.farmer_id)
    );

    if p_message is not null and length(trim(p_message)) > 0 then
      insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
      values (p_offer_id, auth.uid(), p_message,
              jsonb_build_object('amount', v_offer.amount, 'status', 'accepted'));
    end if;

    insert into public.notifications (user_id, title, body, href)
    values (
      v_counterparty, 'Offer accepted',
      'An offer of ' || v_offer.amount || ' on "' || v_listing.title || '" was accepted.',
      '/offers/' || p_offer_id::text
    );

    return 'accepted';
  end if;

  if p_action = 'reject' then
    update public.offers
    set status = 'rejected', latest_message = coalesce(p_message, latest_message),
        updated_by = auth.uid(), reserved_amount = 0
    where id = p_offer_id;

    update public.wallets
    set balance = balance + v_reserved,
        escrow_balance = escrow_balance - v_reserved,
        mediation_balance = mediation_balance - v_reserved
    where user_id = v_offer.investor_id;

    if p_message is not null and length(trim(p_message)) > 0 then
      insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
      values (p_offer_id, auth.uid(), p_message, jsonb_build_object('status', 'rejected'));
    end if;

    insert into public.notifications (user_id, title, body, href)
    values (
      v_counterparty, 'Offer rejected',
      'An offer on "' || v_listing.title || '" was rejected and funds were returned.',
      '/offers/' || p_offer_id::text
    );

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

    -- Only the investor's own proposals move the investor's money.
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
    values (
      v_counterparty, 'Offer adjusted',
      'Terms were adjusted on an offer for "' || v_listing.title || '".',
      '/offers/' || p_offer_id::text
    );

    return 'countered';
  end if;

  raise exception 'Unknown offer action';
end;
$$;

alter function public.invest(uuid, numeric) set search_path = public, extensions;
alter function public.mark_disbursed(uuid, text) set search_path = public, extensions;
