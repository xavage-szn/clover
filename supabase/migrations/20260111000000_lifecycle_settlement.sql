-- Project lifecycle: Investment, In progress (the DAO is live), Matured, Settlement, Settled.
-- Settlement opens the moment a project matures. The business reconciles its accounts and injects
-- profit, then investors are paid automatically, first come first served, by what each is owed.

alter table public.listings
  add column if not exists settlement_started_at timestamptz,
  add column if not exists settlement_ends_at timestamptz,
  add column if not exists settlement_due numeric(16, 2),
  add column if not exists settlement_shortfall numeric(16, 2) not null default 0;

alter table public.platform_settings
  add column if not exists settlement_minutes integer not null default 3 check (settlement_minutes between 1 and 120);

alter table public.pool_events drop constraint if exists pool_events_kind_check;
alter table public.pool_events add constraint pool_events_kind_check
  check (kind in ('raise', 'profit', 'dividend', 'disbursement', 'settlement', 'refund', 'loss', 'reconcile'));

-- What one investor is owed at settlement, by funding type.
create or replace function public.settlement_entitlement(l public.listings, i public.investments)
returns numeric
language plpgsql
stable
as $$
declare
  v_stake numeric;
begin
  if l.funding_model = 'fixed_gain' then
    return round(i.amount * (1 + coalesce(l.fixed_gain_rate, 0) / 100), 2);
  elsif l.funding_model = 'equity' then
    v_stake := coalesce(i.stake_pct,
      case when l.amount_requested > 0 then i.amount / l.amount_requested * coalesce(l.equity_offered, 0) else 0 end);
    return round(i.amount * (1 + v_stake / 100), 2);
  elsif l.units_sold > 0 then
    return round(i.units / l.units_sold * l.pool_value, 2);
  end if;
  return 0;
end;
$$;

-- The DAO is only live while the project is in progress.
create or replace function public.guard_dao_active()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_l public.listings;
begin
  if tg_table_name = 'disbursement_votes' then
    select d.listing_id into v_id from public.disbursement_requests d where d.id = new.request_id;
  else
    v_id := new.listing_id;
  end if;
  select * into v_l from public.listings where id = v_id;
  if not found or v_l.status <> 'in_progress' or (v_l.matures_at is not null and now() >= v_l.matures_at) then
    raise exception 'The DAO is only active while the project is in progress';
  end if;
  return new;
end;
$$;

drop trigger if exists requests_dao_active on public.disbursement_requests;
create trigger requests_dao_active before insert on public.disbursement_requests
  for each row execute function public.guard_dao_active();
drop trigger if exists votes_dao_active on public.disbursement_votes;
create trigger votes_dao_active before insert on public.disbursement_votes
  for each row execute function public.guard_dao_active();

-- A business can reconcile in the settlement window: money from its own balance goes into the project's pool.
create or replace function public.reconcile_account(p_listing_id uuid, p_amount numeric)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_bal numeric;
  v_pool numeric;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found or v_l.farmer_id <> auth.uid() then
    raise exception 'You do not own this opportunity';
  end if;
  if p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;
  if v_l.status <> 'in_progress' or v_l.matures_at is null or now() < v_l.matures_at
     or (v_l.settlement_ends_at is not null and now() >= v_l.settlement_ends_at) then
    raise exception 'Accounts can only be reconciled while the project is in its settlement stage';
  end if;
  select balance into v_bal from public.wallets w where w.user_id = auth.uid() for update;
  if v_bal is null or v_bal < p_amount then
    raise exception 'Insufficient wallet balance to inject this amount';
  end if;
  update public.wallets set balance = balance - p_amount, escrow_balance = escrow_balance + p_amount where user_id = auth.uid();
  update public.listings set pool_value = pool_value + p_amount where id = p_listing_id returning pool_value into v_pool;
  insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
  values (p_listing_id, 'reconcile', p_amount, v_pool,
          case when v_l.units_sold > 0 then v_pool / v_l.units_sold else 0 end, 'Business injected funds to settle investors');
  return v_pool;
end;
$$;

revoke execute on function public.reconcile_account(uuid, numeric) from public, anon;
grant execute on function public.reconcile_account(uuid, numeric) to authenticated;

-- Simulation: a demo business injects profit it earned elsewhere.
create or replace function public.sim_reconcile(p_listing_id uuid, p_amount numeric)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_pool numeric;
begin
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found or v_l.status <> 'in_progress' or v_l.settlement_started_at is null
     or now() >= v_l.settlement_ends_at or p_amount <= 0 then
    return 0;
  end if;
  update public.wallets set escrow_balance = escrow_balance + p_amount where user_id = v_l.farmer_id;
  update public.listings set pool_value = pool_value + p_amount where id = p_listing_id returning pool_value into v_pool;
  insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
  values (p_listing_id, 'reconcile', p_amount, v_pool,
          case when v_l.units_sold > 0 then v_pool / v_l.units_sold else 0 end, 'Business injected funds to settle investors');
  return v_pool;
end;
$$;

revoke execute on function public.sim_reconcile(uuid, numeric) from public, anon, authenticated;
grant execute on function public.sim_reconcile(uuid, numeric) to service_role;

-- Simulation: a project has a bad stretch and its value falls.
create or replace function public.apply_loss(p_listing_id uuid, p_amount numeric)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_lost numeric;
  v_pool numeric;
begin
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found or v_l.status <> 'in_progress' or (v_l.matures_at is not null and now() >= v_l.matures_at) then
    raise exception 'Value only changes while the project is in progress';
  end if;
  v_lost := least(greatest(p_amount, 0), v_l.pool_value);
  if v_lost <= 0 then
    return 0;
  end if;
  update public.wallets set escrow_balance = greatest(escrow_balance - v_lost, 0) where user_id = v_l.farmer_id;
  update public.listings set pool_value = pool_value - v_lost where id = p_listing_id returning pool_value into v_pool;
  insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
  values (p_listing_id, 'loss', v_lost, v_pool,
          case when v_l.units_sold > 0 then v_pool / v_l.units_sold else 0 end, 'A weak period reduced the project value (simulated)');
  return v_lost;
end;
$$;

revoke execute on function public.apply_loss(uuid, numeric) from public, anon, authenticated;
grant execute on function public.apply_loss(uuid, numeric) to service_role;

-- Settlement: opens when the project matures, then pays investors first come first served.
create or replace function public.settle_listing(p_listing_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_minutes integer;
  v_due numeric := 0;
  v_owed numeric;
  v_pay numeric;
  v_avail numeric;
  v_paid numeric := 0;
  v_short numeric := 0;
  v_nav numeric;
  r public.investments;
begin
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found or v_l.status <> 'in_progress' or v_l.matures_at is null or now() < v_l.matures_at then
    return 0;
  end if;

  -- Loans are repaid one by one, each at its own rate, so the project itself has nothing to settle.
  if v_l.funding_model = 'fixed_gain' and exists (select 1 from public.loans where listing_id = p_listing_id) then
    return 0;
  end if;

  -- Matured: open the settlement window.
  if v_l.settlement_started_at is null then
    for r in select i.* from public.investments i where i.listing_id = p_listing_id and i.status = 'active' loop
      v_due := v_due + public.settlement_entitlement(v_l, r);
    end loop;
    select coalesce(settlement_minutes, 3) into v_minutes from public.platform_settings where id = 1;
    v_minutes := coalesce(v_minutes, 3);

    update public.disbursement_requests set status = 'rejected' where listing_id = p_listing_id and status = 'pending';
    update public.listings
    set settlement_started_at = now(),
        settlement_ends_at = now() + make_interval(mins => v_minutes),
        settlement_due = v_due
    where id = p_listing_id;

    insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
    values (p_listing_id, 'settlement', 0, v_l.pool_value,
            case when v_l.units_sold > 0 then v_l.pool_value / v_l.units_sold else 0 end,
            'Project matured. Settlement is open for ' || v_minutes || ' minutes.');

    insert into public.notifications (user_id, title, body, href)
    values (v_l.farmer_id, 'Reconcile your accounts',
            '"' || v_l.title || '" has matured. Investors are owed ' || v_due || ' and the pool holds ' || v_l.pool_value
              || '. Inject profit before settlement closes in ' || v_minutes || ' minutes.',
            '/listings/' || p_listing_id::text || '/analytics');
    insert into public.notifications (user_id, title, body, href)
    select i.investor_id, 'Project matured: settlement is open',
           '"' || v_l.title || '" has matured. You will be paid automatically, first come first served, in ' || v_minutes || ' minutes.',
           '/listings/' || p_listing_id::text
    from public.investments i where i.listing_id = p_listing_id and i.status = 'active';
    return 0;
  end if;

  if now() < v_l.settlement_ends_at then
    return 0;
  end if;

  -- Settled: pay in the order investors came in, each up to what they are owed, until the pool runs out.
  v_avail := greatest(v_l.pool_value, 0);
  v_nav := case when v_l.units_sold > 0 then v_l.pool_value / v_l.units_sold else 0 end;

  for r in
    select i.* from public.investments i
    where i.listing_id = p_listing_id and i.status = 'active'
    order by i.created_at asc, i.id asc
  loop
    v_owed := public.settlement_entitlement(v_l, r);
    v_pay := least(v_owed, v_avail);
    v_avail := v_avail - v_pay;
    v_short := v_short + (v_owed - v_pay);

    if v_pay > 0 then
      update public.wallets set balance = balance + v_pay where user_id = r.investor_id;
      insert into public.transactions (user_id, type, amount, status, reference, description, listing_id, metadata)
      values (r.investor_id, 'investment_return', v_pay, 'completed',
              'SET-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
              'Settlement of ' || v_l.title, p_listing_id,
              jsonb_build_object('kind', 'settlement', 'invested', r.amount, 'owed', v_owed));
    end if;
    update public.investments set status = 'completed', settled_amount = v_pay where id = r.id;
    insert into public.notifications (user_id, title, body, href)
    values (r.investor_id,
            case when v_pay >= v_owed - 0.005 then 'Settled in full' else 'Settled in part' end,
            case when v_pay >= v_owed - 0.005
              then '"' || v_l.title || '" settled. You received ' || v_pay || ' for ' || r.amount || ' invested.'
              else '"' || v_l.title || '" settled short. You received ' || v_pay || ' of the ' || v_owed || ' you were owed. You can raise a dispute.'
            end,
            case when v_pay >= v_owed - 0.005 then '/listings/' || p_listing_id::text
                 else '/disputes/new?listing=' || p_listing_id::text end);
    v_paid := v_paid + v_pay;
  end loop;

  -- The pool leaves the farmer's escrow. Anything investors were not owed goes back to the farmer.
  update public.wallets
  set escrow_balance = greatest(escrow_balance - v_l.pool_value, 0),
      balance = balance + greatest(v_l.pool_value - v_paid, 0)
  where user_id = v_l.farmer_id;

  update public.listings
  set status = 'matured', settled_at = now(), pool_value = 0, settlement_shortfall = v_short
  where id = p_listing_id;

  insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
  values (p_listing_id, 'settlement', v_paid, 0, v_nav,
          case when v_short > 0.005 then 'Settled with a shortfall of ' || v_short else 'Everyone was settled in full' end);

  insert into public.notifications (user_id, title, body, href)
  values (v_l.farmer_id,
          case when v_short > 0.005 then 'Settled with a shortfall' else 'Project settled' end,
          case when v_short > 0.005
            then '"' || v_l.title || '" settled and investors were short by ' || v_short || '. Investors may raise disputes.'
            else '"' || v_l.title || '" settled and every investor was paid in full.' end,
          '/listings/' || p_listing_id::text);

  return v_paid;
end;
$$;

revoke execute on function public.settle_listing(uuid) from public, anon, authenticated;
grant execute on function public.settle_listing(uuid) to service_role;

-- Value only changes while the project is in progress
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
  if v_l.status <> 'in_progress' or (v_l.matures_at is not null and now() >= v_l.matures_at) then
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
