-- Project lifecycle and settlement: part 1 of 2
-- Run the parts of this group in order, one at a time. Wait for 'Success' before the next.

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
