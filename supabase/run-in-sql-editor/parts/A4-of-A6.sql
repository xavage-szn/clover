-- Loans, companies, trading and contracts: part 4 of 6
-- Run the parts of this group in order, one at a time. Wait for 'Success' before the next.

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

  -- Loans are repaid one by one, each at its own rate, so the project itself has nothing to settle.
  if v_l.funding_model = 'fixed_gain' and exists (select 1 from public.loans where listing_id = p_listing_id) then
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
-- 8. Companies
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.core_register_company(
  p_owner uuid,
  p_name text,
  p_ticker text,
  p_sector text,
  p_description text,
  p_initial_price numeric,
  p_total_shares numeric
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role public.user_role;
  v_ticker text := upper(trim(coalesce(p_ticker, '')));
  v_id uuid;
begin
  select role into v_role from public.profiles where id = p_owner;
  if v_role is null or v_role <> 'farmer' then
    raise exception 'Only business accounts can register a company';
  end if;
  if p_name is null or char_length(trim(p_name)) < 2 or char_length(trim(p_name)) > 60 then
    raise exception 'The company name must be 2 to 60 characters';
  end if;
  if v_ticker !~ '^[A-Z]{3,5}$' then
    raise exception 'The ticker must be 3 to 5 letters';
  end if;
  if p_initial_price is null or p_initial_price < 1 or p_initial_price > 1000000 then
    raise exception 'The initial share price must be between 1 and 1,000,000';
  end if;
  if p_total_shares is null or p_total_shares < 1000 or p_total_shares > 100000000 or p_total_shares <> floor(p_total_shares) then
    raise exception 'Issue a whole number of shares, from 1,000 to 100,000,000';
  end if;
  if (select count(*) from public.companies where owner_id = p_owner) >= 3 then
    raise exception 'You can register up to 3 companies';
  end if;
  if exists (select 1 from public.companies where ticker = v_ticker) then
    raise exception 'The ticker % is already taken', v_ticker;
  end if;

  insert into public.companies (owner_id, name, ticker, sector, description, initial_price, price, total_shares)
  values (p_owner, trim(p_name), v_ticker, coalesce(nullif(trim(p_sector), ''), 'Agro'), coalesce(trim(p_description), ''),
          round(p_initial_price, 2), round(p_initial_price, 4), p_total_shares)
  returning id into v_id;

  insert into public.company_holdings (company_id, user_id, units, cost_basis) values (v_id, p_owner, p_total_shares, 0);
  insert into public.company_prices (company_id, price, volume) values (v_id, round(p_initial_price, 4), 0);
  insert into public.company_events (company_id, kind, amount, note)
  values (v_id, 'registered', null, trim(p_name) || ' registered on Clover as ' || v_ticker);
  return v_id;
end;
$$;

revoke execute on function public.core_register_company(uuid, text, text, text, text, numeric, numeric) from public, anon, authenticated;

grant execute on function public.core_register_company(uuid, text, text, text, text, numeric, numeric) to service_role;

create or replace function public.register_company(
  p_name text, p_ticker text, p_sector text, p_description text, p_initial_price numeric, p_total_shares numeric
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  return public.core_register_company(auth.uid(), p_name, p_ticker, p_sector, p_description, p_initial_price, p_total_shares);
end;
$$;

revoke execute on function public.register_company(text, text, text, text, numeric, numeric) from public, anon;

grant execute on function public.register_company(text, text, text, text, numeric, numeric) to authenticated;

-- Going live opens the market: a fifth of the shares move to the market and a starting reserve backs sales.
create or replace function public.core_go_live(p_owner uuid, p_company_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.companies;
  v_float numeric;
begin
  select * into c from public.companies where id = p_company_id for update;
  if not found or c.owner_id <> p_owner then
    raise exception 'Company not found';
  end if;
  if c.status <> 'registered' then
    raise exception 'This company is already live';
  end if;
  v_float := floor(c.total_shares * 0.2);
  update public.company_holdings set units = units - v_float where company_id = c.id and user_id = p_owner;
  update public.companies
  set status = 'live', went_live_at = now(), market_units = v_float,
      liquidity = round(v_float * c.price * 0.3, 2)
  where id = c.id;
  insert into public.company_prices (company_id, price, volume) values (c.id, c.price, 0);
  insert into public.company_events (company_id, kind, amount, note)
  values (c.id, 'live', null, c.name || ' went live. ' || v_float || ' shares are now tradable.');
  insert into public.notifications (user_id, title, body, href)
  values (p_owner, c.ticker || ' is live', c.name || ' is now live on the trade page. You can list shares for sale.', '/trade/' || c.ticker);
end;
$$;

revoke execute on function public.core_go_live(uuid, uuid) from public, anon, authenticated;

grant execute on function public.core_go_live(uuid, uuid) to service_role;

create or replace function public.go_live_company(p_company_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  perform public.core_go_live(auth.uid(), p_company_id);
end;
$$;

revoke execute on function public.go_live_company(uuid) from public, anon;

grant execute on function public.go_live_company(uuid) to authenticated;

-- A live company lists some of its shares for sale. The listing shows as an opportunity.
create or replace function public.core_list_shares(p_owner uuid, p_company_id uuid, p_units numeric)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.companies;
  h public.company_holdings;
  v_units numeric := floor(coalesce(p_units, 0));
  v_price numeric;
  v_min integer;
  v_id uuid;
begin
  select * into c from public.companies where id = p_company_id for update;
  if not found or c.owner_id <> p_owner then
    raise exception 'Company not found';
  end if;
  if c.status <> 'live' then
    raise exception 'Take the company live before listing shares';
  end if;
  if v_units < 1 then
    raise exception 'List at least 1 share';
  end if;
  if exists (select 1 from public.listings where company_id = c.id and status = 'active') then
    raise exception 'This company already has shares on offer. Wait until they sell or cancel the offering.';
  end if;
  select * into h from public.company_holdings where company_id = c.id and user_id = p_owner for update;
  if not found or h.units < v_units then
    raise exception 'You only hold % shares that are free to list', coalesce(h.units, 0);
  end if;

  v_price := round(c.price, 2);
  select coalesce(min_runtime_minutes, 2) into v_min from public.platform_settings where id = 1;
  update public.company_holdings set units = units - v_units where company_id = c.id and user_id = p_owner;

  insert into public.listings (
    farmer_id, title, description, category, location, funding_model, amount_requested, duration_months, duration_minutes,
    share_price, status, company_id, funding_ends_at
  )
  values (
    p_owner, c.name || ' (' || c.ticker || ') shares',
    c.name || ' is offering ' || v_units || ' shares at ' || v_price || ' each. Shareholders earn dividends the longer they hold, '
      || 'and the company reinvests the rest of its profit, which grows the value of every share.',
    c.sector, 'Nigeria', 'shares', round(v_units * v_price, 2), 1, coalesce(v_min, 2),
    v_price, 'active', c.id, '2100-01-01'::timestamptz
  )
  returning id into v_id;

  insert into public.company_events (company_id, kind, amount, note)
  values (c.id, 'offering', round(v_units * v_price, 2), v_units || ' shares listed at ' || v_price);
  return v_id;
end;
$$;

revoke execute on function public.core_list_shares(uuid, uuid, numeric) from public, anon, authenticated;

grant execute on function public.core_list_shares(uuid, uuid, numeric) to service_role;

create or replace function public.list_company_shares(p_company_id uuid, p_units numeric)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  return public.core_list_shares(auth.uid(), p_company_id, p_units);
end;
$$;

revoke execute on function public.list_company_shares(uuid, numeric) from public, anon;
