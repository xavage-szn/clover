-- Loans, companies, trading and contracts: part 5 of 6
-- Run the parts of this group in order, one at a time. Wait for 'Success' before the next.

grant execute on function public.list_company_shares(uuid, numeric) to authenticated;

create or replace function public.cancel_company_offering(p_listing_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.listings;
  v_left numeric;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select * into l from public.listings where id = p_listing_id for update;
  if not found or l.company_id is null or l.farmer_id <> auth.uid() then
    raise exception 'Offering not found';
  end if;
  if l.status <> 'active' then
    raise exception 'This offering is not open';
  end if;
  v_left := round((l.amount_requested - l.amount_raised) / l.share_price, 4);
  update public.company_holdings set units = units + v_left where company_id = l.company_id and user_id = l.farmer_id;
  update public.listings set status = 'closed', raise_closed_at = now(), rejection_reason = 'The company withdrew this offering.'
  where id = p_listing_id;
end;
$$;

revoke execute on function public.cancel_company_offering(uuid) from public, anon;

grant execute on function public.cancel_company_offering(uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 9. Buying and trading shares
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.core_buy_offering(p_buyer uuid, p_listing_id uuid, p_units numeric)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  l public.listings;
  c public.companies;
  v_units numeric := floor(coalesce(p_units, 0));
  v_left numeric;
  v_cost numeric;
  v_bal numeric;
  v_trade uuid;
  v_contract uuid;
begin
  if v_units < 1 then
    raise exception 'Buy at least 1 share';
  end if;
  select * into l from public.listings where id = p_listing_id for update;
  if not found or l.company_id is null then
    raise exception 'Share offering not found';
  end if;
  if l.status <> 'active' then
    raise exception 'This share offering is closed';
  end if;
  select * into c from public.companies where id = l.company_id for update;
  if c.owner_id = p_buyer then
    raise exception 'You cannot buy shares in your own offering';
  end if;
  v_left := floor(round((l.amount_requested - l.amount_raised) / l.share_price, 4));
  if v_units > v_left then
    raise exception 'Only % shares are left in this offering', v_left;
  end if;
  v_cost := round(v_units * l.share_price, 2);

  select balance into v_bal from public.wallets where user_id = p_buyer for update;
  if v_bal is null or v_bal < v_cost then
    raise exception 'Insufficient wallet balance. Fund your wallet first.';
  end if;
  update public.wallets set balance = balance - v_cost where user_id = p_buyer;
  update public.companies set treasury = treasury + v_cost where id = c.id;

  insert into public.company_holdings (company_id, user_id, units, cost_basis, first_bought_at)
  values (c.id, p_buyer, v_units, v_cost, now())
  on conflict (company_id, user_id) do update
    set units = public.company_holdings.units + excluded.units,
        cost_basis = public.company_holdings.cost_basis + excluded.cost_basis,
        first_bought_at = case when public.company_holdings.units = 0 then now() else public.company_holdings.first_bought_at end;

  insert into public.company_trades (company_id, user_id, side, kind, units, price, amount, listing_id)
  values (c.id, p_buyer, 'buy', 'primary', v_units, l.share_price, v_cost, l.id)
  returning id into v_trade;

  update public.listings
  set amount_raised = amount_raised + v_cost,
      units_sold = units_sold + v_units,
      status = case when v_left - v_units < 1 then 'funded'::public.listing_status else status end,
      raise_closed_at = case when v_left - v_units < 1 then now() else raise_closed_at end
  where id = l.id;

  insert into public.transactions (user_id, type, amount, status, reference, description, listing_id, metadata)
  values (p_buyer, 'investment', v_cost, 'completed', public.new_ref('SHR'),
          'Bought ' || v_units || ' ' || c.ticker || ' shares', l.id,
          jsonb_build_object('kind', 'shares', 'ticker', c.ticker, 'units', v_units, 'price', l.share_price));
  insert into public.company_events (company_id, kind, amount, note)
  values (c.id, 'offering_sale', v_cost, v_units || ' shares bought from the offering');
  insert into public.notifications (user_id, title, body, href)
  values (c.owner_id, 'Shares sold', v_units || ' ' || c.ticker || ' shares were bought for ' || v_cost || '. The money went into the company.',
          '/trade/' || c.ticker);

  select id into v_contract from public.contracts where source_id = v_trade limit 1;
  return jsonb_build_object('amount', v_cost, 'units', v_units, 'price', l.share_price, 'contract_id', v_contract);
end;
$$;

revoke execute on function public.core_buy_offering(uuid, uuid, numeric) from public, anon, authenticated;

grant execute on function public.core_buy_offering(uuid, uuid, numeric) to service_role;

create or replace function public.buy_offering_shares(p_listing_id uuid, p_units numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  return public.core_buy_offering(auth.uid(), p_listing_id, p_units);
end;
$$;

revoke execute on function public.buy_offering_shares(uuid, numeric) from public, anon;

grant execute on function public.buy_offering_shares(uuid, numeric) to authenticated;

-- Market orders: price moves with the size of the order against the number of shares in the company.
create or replace function public.core_market_order(p_user uuid, p_company_id uuid, p_side text, p_units numeric)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  c public.companies;
  h public.company_holdings;
  v_units numeric := floor(coalesce(p_units, 0));
  v_impact numeric;
  v_exec numeric;
  v_new numeric;
  v_amount numeric;
  v_bal numeric;
  v_trade uuid;
  v_contract uuid;
  v_cost_out numeric;
begin
  if p_side not in ('buy', 'sell') then
    raise exception 'Unknown order side';
  end if;
  if v_units < 1 then
    raise exception 'Trade at least 1 share';
  end if;
  select * into c from public.companies where id = p_company_id for update;
  if not found then
    raise exception 'Company not found';
  end if;
  if c.status <> 'live' then
    raise exception 'Trading has not opened for this company yet';
  end if;
  v_impact := least(0.05, v_units / c.total_shares * 1.5);

  if p_side = 'buy' then
    if v_units > c.market_units then
      raise exception 'Only % shares are available on the market right now', floor(c.market_units);
    end if;
    v_exec := round(c.price * (1 + 0.004 + v_impact / 2), 4);
    v_new := round(c.price * (1 + v_impact), 4);
    v_amount := round(v_units * v_exec, 2);
    select balance into v_bal from public.wallets where user_id = p_user for update;
    if v_bal is null or v_bal < v_amount then
      raise exception 'Insufficient wallet balance. Fund your wallet first.';
    end if;
    update public.wallets set balance = balance - v_amount where user_id = p_user;
    update public.companies
    set price = v_new, market_units = market_units - v_units, liquidity = liquidity + v_amount
    where id = c.id;
    insert into public.company_holdings (company_id, user_id, units, cost_basis, first_bought_at)
    values (c.id, p_user, v_units, v_amount, now())
    on conflict (company_id, user_id) do update
      set units = public.company_holdings.units + excluded.units,
          cost_basis = public.company_holdings.cost_basis + excluded.cost_basis,
          first_bought_at = case when public.company_holdings.units = 0 then now() else public.company_holdings.first_bought_at end;
    insert into public.transactions (user_id, type, amount, status, reference, description, metadata)
    values (p_user, 'investment', v_amount, 'completed', public.new_ref('TRD'),
            'Bought ' || v_units || ' ' || c.ticker || ' at ' || v_exec,
            jsonb_build_object('kind', 'trade', 'ticker', c.ticker, 'side', 'buy', 'units', v_units, 'price', v_exec));
  else
    select * into h from public.company_holdings where company_id = c.id and user_id = p_user for update;
    if not found or h.units < v_units then
      raise exception 'You only own % shares of %', coalesce(h.units, 0), c.ticker;
    end if;
    v_exec := round(c.price * (1 - 0.004 - v_impact / 2), 4);
    v_new := greatest(round(c.price * (1 - v_impact), 4), round(c.initial_price * 0.05, 4));
    v_amount := round(v_units * v_exec, 2);
    if v_amount > c.liquidity then
      raise exception 'The market cannot absorb a sale that big right now. Try fewer shares.';
    end if;
    v_cost_out := round(h.cost_basis * v_units / nullif(h.units, 0), 2);
    update public.company_holdings
    set units = units - v_units, cost_basis = greatest(cost_basis - coalesce(v_cost_out, 0), 0)
    where company_id = c.id and user_id = p_user;
    update public.companies
    set price = v_new, market_units = market_units + v_units, liquidity = liquidity - v_amount
    where id = c.id;
    update public.wallets set balance = balance + v_amount where user_id = p_user;
    insert into public.transactions (user_id, type, amount, status, reference, description, metadata)
    values (p_user, 'investment_return', v_amount, 'completed', public.new_ref('TRD'),
            'Sold ' || v_units || ' ' || c.ticker || ' at ' || v_exec,
            jsonb_build_object('kind', 'trade', 'ticker', c.ticker, 'side', 'sell', 'units', v_units, 'price', v_exec));
  end if;

  insert into public.company_trades (company_id, user_id, side, kind, units, price, amount)
  values (c.id, p_user, p_side, 'market', v_units, v_exec, v_amount)
  returning id into v_trade;
  insert into public.company_prices (company_id, price, volume) values (c.id, v_new, v_units);

  select id into v_contract from public.contracts where source_id = v_trade limit 1;
  return jsonb_build_object('amount', v_amount, 'units', v_units, 'price', v_exec, 'new_price', v_new, 'contract_id', v_contract);
end;
$$;

revoke execute on function public.core_market_order(uuid, uuid, text, numeric) from public, anon, authenticated;

grant execute on function public.core_market_order(uuid, uuid, text, numeric) to service_role;

create or replace function public.market_order(p_company_id uuid, p_side text, p_units numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  return public.core_market_order(auth.uid(), p_company_id, p_side, p_units);
end;
$$;

revoke execute on function public.market_order(uuid, text, numeric) from public, anon;

grant execute on function public.market_order(uuid, text, numeric) to authenticated;
