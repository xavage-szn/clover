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
