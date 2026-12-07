-- Company deposit, queue and verification: part 2 of 2
-- Run the parts of this group in order, one at a time. Wait for 'Success' before the next.

-- ---------------------------------------------------------------------------
-- Queue release: lists every company whose wait is over
-- ---------------------------------------------------------------------------
create or replace function public.release_company(p_company_id uuid)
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
  if not found or c.status not in ('queued', 'registered') then
    return;
  end if;
  v_float := floor(c.total_shares * 0.2);
  update public.company_holdings set units = greatest(units - v_float, 0) where company_id = c.id and user_id = c.owner_id;
  update public.companies
  set status = 'live', went_live_at = now(), market_units = v_float,
      liquidity = round(v_float * c.price * 0.3, 2)
  where id = c.id;
  insert into public.company_prices (company_id, price, volume) values (c.id, c.price, 0);
  insert into public.company_events (company_id, kind, amount, note)
  values (c.id, 'live', null, c.name || ' was listed. ' || v_float || ' shares are now tradable.');
  insert into public.notifications (user_id, title, body, href)
  values (c.owner_id, c.ticker || ' is listed', c.name || ' is live on the market. You can list shares for sale and get verified.', '/trade/' || c.ticker);
end;
$$;

revoke execute on function public.release_company(uuid) from public, anon, authenticated;

grant execute on function public.release_company(uuid) to service_role;

create or replace function public.release_due_companies()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_n integer := 0;
begin
  for r in select id from public.companies where status = 'queued' and queue_release_at <= now() order by queue_release_at loop
    perform public.release_company(r.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

revoke execute on function public.release_due_companies() from public, anon;

grant execute on function public.release_due_companies() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Verification: a paid checkmark
-- ---------------------------------------------------------------------------
create or replace function public.core_verify_company(p_owner uuid, p_company_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  c public.companies;
  v_fee numeric;
  v_balance numeric;
begin
  select * into c from public.companies where id = p_company_id for update;
  if not found or c.owner_id <> p_owner then
    raise exception 'Company not found';
  end if;
  if c.status <> 'live' then
    raise exception 'A company can be verified once it is listed';
  end if;
  if c.verified then
    raise exception 'This company is already verified';
  end if;
  select coalesce(verification_fee, 50000) into v_fee from public.platform_settings where id = 1;
  select balance into v_balance from public.wallets where user_id = p_owner for update;
  if coalesce(v_balance, 0) < v_fee then
    raise exception 'Insufficient wallet balance. Verification costs %.', to_char(v_fee, 'FM999,999,999,990.00');
  end if;
  update public.wallets set balance = balance - v_fee where user_id = p_owner;
  update public.companies set verified = true, verified_at = now() where id = c.id;
  insert into public.transactions (user_id, type, amount, status, reference, description, metadata)
  values (p_owner, 'investment', v_fee, 'completed', public.new_ref('VRF'),
          'Verification fee for ' || c.ticker, jsonb_build_object('kind', 'company_verification', 'company_id', c.id));
  insert into public.company_events (company_id, kind, amount, note)
  values (c.id, 'verified', v_fee, c.name || ' is now a verified company.');
  insert into public.notifications (user_id, title, body, href)
  values (p_owner, c.ticker || ' is verified', 'Your verified checkmark is live. ' || c.name || ' now ranks first on the market and opportunity lists.', '/trade/' || c.ticker);
  return v_fee;
end;
$$;

revoke execute on function public.core_verify_company(uuid, uuid) from public, anon, authenticated;

grant execute on function public.core_verify_company(uuid, uuid) to service_role;

create or replace function public.verify_company(p_company_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  return public.core_verify_company(auth.uid(), p_company_id);
end;
$$;

revoke execute on function public.verify_company(uuid) from public, anon;

grant execute on function public.verify_company(uuid) to authenticated;
