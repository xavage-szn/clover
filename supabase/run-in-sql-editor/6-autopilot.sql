-- Clover autopilot: per-investor limit, faster default limits, a clean start from zero, and database housekeeping.
-- Run AFTER 4-admin-platform.sql. Safe to run more than once.

-- Clover autopilot: per-investor limit, faster default limits, a clean start from zero,
-- and database-side housekeeping that keeps the trade cycle moving without the app.
-- Run after 4-admin-platform.sql. Safe to run more than once.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Faster default limits and a limit on how much one investor can hold
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.platform_settings
  add column if not exists max_investor_share_pct numeric(5, 2) not null default 40
    check (max_investor_share_pct > 0 and max_investor_share_pct <= 100);

alter table public.platform_settings alter column min_runtime_minutes set default 2;
alter table public.platform_settings alter column max_runtime_minutes set default 60;
alter table public.platform_settings alter column min_funding_minutes set default 3;
alter table public.platform_settings alter column max_funding_minutes set default 20;

-- Only moves the old defaults. Limits an admin already changed are left alone.
update public.platform_settings
set min_runtime_minutes = 2,
    max_runtime_minutes = 60,
    min_funding_minutes = 3,
    max_funding_minutes = 20
where id = 1
  and min_runtime_minutes = 5
  and max_runtime_minutes = 1440
  and min_funding_minutes = 10
  and max_funding_minutes = 120;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. One investor can no longer fill a whole raise
-- ─────────────────────────────────────────────────────────────────────────────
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
  v_pct numeric;
  v_cap numeric;
  v_have numeric;
  v_allow numeric;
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
      raise exception 'Investor limit reached: one investor can hold at most % percent of a project (%).', v_pct, v_cap;
    end if;
    raise exception 'Investor limit: one investor can hold at most % percent of a project. You can add up to % more.', v_pct, v_allow;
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

revoke execute on function public.apply_investment(uuid, uuid, numeric, boolean) from public, anon, authenticated;
grant execute on function public.apply_investment(uuid, uuid, numeric, boolean) to service_role;

-- Offers over the limit are refused when they are sent or raised, before any money is reserved.
create or replace function public.guard_offer_cap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_l public.listings;
  v_pct numeric;
  v_have numeric;
  v_allow numeric;
begin
  if tg_op = 'UPDATE' and new.amount is not distinct from old.amount then
    return new;
  end if;
  select * into v_l from public.listings where id = new.listing_id;
  if not found then
    return new;
  end if;
  select coalesce(max_investor_share_pct, 100) into v_pct from public.platform_settings where id = 1;
  v_pct := coalesce(v_pct, 100);
  if v_pct >= 100 then
    return new;
  end if;
  select coalesce(sum(i.amount), 0) into v_have
  from public.investments i
  where i.listing_id = new.listing_id and i.investor_id = new.investor_id and i.status <> 'cancelled';
  v_allow := greatest(round(v_l.amount_requested * v_pct / 100, 2) - v_have, 0);
  if new.amount > v_allow + 0.005 then
    raise exception 'Investor limit: one investor can hold at most % percent of a project. This offer can be at most %.', v_pct, v_allow;
  end if;
  return new;
end;
$$;

drop trigger if exists offers_cap on public.offers;
create trigger offers_cap before insert or update on public.offers
  for each row execute function public.guard_offer_cap();

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Everything starts from zero
-- Raises that were seeded with made-up progress are reset to what investors really put in.
-- ─────────────────────────────────────────────────────────────────────────────
update public.listings l
set amount_raised = s.amt,
    pool_value = s.amt,
    units_sold = s.units
from (
  select l2.id,
         coalesce(sum(i.amount) filter (where i.status <> 'cancelled'), 0) as amt,
         coalesce(sum(i.units) filter (where i.status <> 'cancelled'), 0) as units
  from public.listings l2
  left join public.investments i on i.listing_id = l2.id
  where l2.status = 'active'
  group by l2.id
) s
where l.id = s.id
  and l.status = 'active'
  and (l.amount_raised <> s.amt or l.pool_value <> s.amt or l.units_sold <> s.units);

-- Open raises with nobody in them get a fresh window, so bots have time to fill them.
update public.listings
set funding_ends_at = now() + make_interval(mins => coalesce((select max_funding_minutes from public.platform_settings where id = 1), 20))
where status = 'active'
  and amount_raised = 0
  and (funding_ends_at is null or funding_ends_at < now() + interval '1 minute');

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Housekeeping inside the database
-- Closes votes, settles matured projects and refunds raises that ran out of time,
-- even when nobody has the app open.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.sim_housekeeping()
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  r record;
  v_done integer := 0;
begin
  if not coalesce((select enabled from public.sim_state where id = 1), true) then
    return 0;
  end if;

  for r in select id from public.disbursement_requests where status = 'pending' and voting_ends_at <= now() loop
    begin
      perform public.finalize_disbursement(r.id);
      v_done := v_done + 1;
    exception when others then null;
    end;
  end loop;

  for r in select id from public.listings where status = 'in_progress' and matures_at <= now() loop
    begin
      perform public.settle_listing(r.id);
      v_done := v_done + 1;
    exception when others then null;
    end;
  end loop;

  for r in select id from public.listings where status = 'active' and funding_ends_at <= now() loop
    begin
      perform public.expire_unfilled_listing(r.id);
      v_done := v_done + 1;
    exception when others then null;
    end;
  end loop;

  return v_done;
end;
$$;

revoke execute on function public.sim_housekeeping() from public, anon, authenticated;
grant execute on function public.sim_housekeeping() to service_role;

-- Runs every minute when the pg_cron extension is available (Supabase: Database > Extensions).
-- If it is not available this does nothing, and the app's own autopilot covers the same work.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'clover-housekeeping';
    perform cron.schedule('clover-housekeeping', '* * * * *', 'select public.sim_housekeeping()');
  end if;
exception when others then
  raise notice 'pg_cron is not enabled, skipping the scheduled housekeeping job.';
end $$;
