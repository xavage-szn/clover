alter table public.platform_settings
  add column if not exists max_investor_share_pct numeric(5, 2) not null default 40
    check (max_investor_share_pct > 0 and max_investor_share_pct <= 100);

alter table public.platform_settings alter column min_runtime_minutes set default 2;
alter table public.platform_settings alter column max_runtime_minutes set default 60;
alter table public.platform_settings alter column min_funding_minutes set default 3;
alter table public.platform_settings alter column max_funding_minutes set default 20;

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

update public.listings
set funding_ends_at = now() + make_interval(mins => coalesce((select max_funding_minutes from public.platform_settings where id = 1), 20))
where status = 'active'
  and amount_raised = 0
  and (funding_ends_at is null or funding_ends_at < now() + interval '1 minute');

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
