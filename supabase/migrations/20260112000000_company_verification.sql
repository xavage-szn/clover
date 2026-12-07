-- Company registration with a capital deposit, partners and a listing queue,
-- plus a paid verified checkmark that lifts a company to the top of the lists.
--
-- Run after 20260110000000_loans_companies_contracts.sql.

alter table public.platform_settings
  add column if not exists verification_fee numeric(14, 2) not null default 50000,
  add column if not exists queue_minutes integer not null default 2;

alter table public.companies
  add column if not exists verified boolean not null default false,
  add column if not exists verified_at timestamptz,
  add column if not exists deposit numeric(18, 2) not null default 0,
  add column if not exists queued_at timestamptz,
  add column if not exists queue_release_at timestamptz;

alter table public.companies drop constraint if exists companies_status_check;
alter table public.companies
  add constraint companies_status_check check (status in ('registered', 'queued', 'live', 'suspended'));

create index if not exists companies_verified_idx on public.companies (verified, created_at desc);

create table if not exists public.company_partners (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  units numeric(18, 4) not null check (units >= 1),
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);

alter table public.company_partners enable row level security;
drop policy if exists "partners_read" on public.company_partners;
create policy "partners_read" on public.company_partners for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- Contract for a company registration (written after partners are known)
-- ---------------------------------------------------------------------------
drop trigger if exists contract_companies on public.companies;

create or replace function public.make_company_contract(p_company_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  c public.companies;
  o public.profiles;
  v_terms jsonb;
  v_id uuid;
  r record;
begin
  select * into c from public.companies where id = p_company_id;
  select * into o from public.profiles where id = c.owner_id;
  v_terms := jsonb_build_array(
    jsonb_build_object('label', 'Company', 'value', c.name),
    jsonb_build_object('label', 'Ticker', 'value', c.ticker),
    jsonb_build_object('label', 'Sector', 'value', c.sector),
    jsonb_build_object('label', 'Initial share price', 'value', 'NGN ' || to_char(c.initial_price, 'FM999,999,999,990.00')),
    jsonb_build_object('label', 'Shares issued', 'value', to_char(c.total_shares, 'FM999,999,999,990')),
    jsonb_build_object('label', 'Capital deposited', 'value', 'NGN ' || to_char(c.deposit, 'FM999,999,999,990.00') || ' (100% of the initial share value)')
  );
  for r in
    select p.full_name, cp.units from public.company_partners cp
    join public.profiles p on p.id = cp.user_id where cp.company_id = c.id order by cp.created_at
  loop
    v_terms := v_terms || jsonb_build_array(jsonb_build_object(
      'label', 'Partner',
      'value', r.full_name || ' holds ' || to_char(r.units, 'FM999,999,999,990') || ' shares'));
  end loop;
  v_terms := v_terms || jsonb_build_array(
    jsonb_build_object('label', 'Listing', 'value', 'The company enters the listing queue and goes live on the market when the queue releases it. 20% of the founder shares then open for trading.'),
    jsonb_build_object('label', 'Verification', 'value', 'Once listed, the company may pay for a verified checkmark, which ranks it first on the market and opportunity lists.'),
    jsonb_build_object('label', 'Dividends', 'value', 'Part of every profit is paid to shareholders, with longer holders earning more per share. The rest is reinvested into the company.'),
    jsonb_build_object('label', 'Date', 'value', to_char(now(), 'DD Mon YYYY HH24:MI'))
  );
  insert into public.contracts (ref, kind, investor_id, counterparty_id, business_name, representative_name, title, amount, company_id, source_id, terms)
  values (public.new_ref('CMP'), 'company', c.owner_id, null, c.name, o.full_name, 'Company registration agreement',
          c.deposit, c.id, c.id, v_terms)
  returning id into v_id;
  return v_id;
exception when others then
  raise warning 'company contract not written: %', sqlerrm;
  return null;
end;
$$;

revoke execute on function public.make_company_contract(uuid) from public, anon, authenticated;
grant execute on function public.make_company_contract(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Registration: deposit 100% of the initial share value, split shares, queue
-- ---------------------------------------------------------------------------
drop function if exists public.register_company(text, text, text, text, numeric, numeric);
drop function if exists public.core_register_company(uuid, text, text, text, text, numeric, numeric);

create or replace function public.core_register_company(
  p_owner uuid,
  p_name text,
  p_ticker text,
  p_sector text,
  p_description text,
  p_initial_price numeric,
  p_total_shares numeric,
  p_partners jsonb default '[]'::jsonb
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
  v_deposit numeric;
  v_balance numeric;
  v_minutes integer;
  v_partner jsonb;
  v_pid uuid;
  v_units numeric;
  v_partner_units numeric := 0;
  v_count integer := 0;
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
  if p_partners is not null and jsonb_typeof(p_partners) <> 'array' then
    raise exception 'Partners must be a list';
  end if;
  if jsonb_array_length(coalesce(p_partners, '[]'::jsonb)) > 5 then
    raise exception 'You can add up to 5 partners';
  end if;

  v_deposit := round(p_initial_price * p_total_shares, 2);
  select balance into v_balance from public.wallets where user_id = p_owner for update;
  if coalesce(v_balance, 0) < v_deposit then
    raise exception 'Insufficient wallet balance. Registering needs a capital deposit of % (100%% of the initial share value).',
      to_char(v_deposit, 'FM999,999,999,990.00');
  end if;

  select coalesce(queue_minutes, 2) into v_minutes from public.platform_settings where id = 1;

  insert into public.companies (owner_id, name, ticker, sector, description, initial_price, price, total_shares,
                                status, deposit, treasury, queued_at, queue_release_at)
  values (p_owner, trim(p_name), v_ticker, coalesce(nullif(trim(p_sector), ''), 'Agro'), coalesce(trim(p_description), ''),
          round(p_initial_price, 2), round(p_initial_price, 4), p_total_shares,
          'queued', v_deposit, v_deposit, now(), now() + make_interval(mins => coalesce(v_minutes, 2)))
  returning id into v_id;

  -- partners: resolve by email, record their shares
  for v_partner in select * from jsonb_array_elements(coalesce(p_partners, '[]'::jsonb)) loop
    v_units := floor(coalesce((v_partner ->> 'units')::numeric, 0));
    select id into v_pid from public.profiles where lower(email) = lower(trim(coalesce(v_partner ->> 'email', '')));
    if v_pid is null then
      raise exception 'No Clover account was found for %', coalesce(v_partner ->> 'email', 'a partner');
    end if;
    if v_pid = p_owner then
      raise exception 'You cannot add yourself as a partner';
    end if;
    if v_units < 1 then
      raise exception 'Each partner needs at least 1 share';
    end if;
    if exists (select 1 from public.company_partners where company_id = v_id and user_id = v_pid) then
      raise exception 'A partner was added twice';
    end if;
    insert into public.company_partners (company_id, user_id, units) values (v_id, v_pid, v_units);
    insert into public.company_holdings (company_id, user_id, units, cost_basis) values (v_id, v_pid, v_units, 0);
    v_partner_units := v_partner_units + v_units;
    v_count := v_count + 1;
    insert into public.notifications (user_id, title, body, href)
    values (v_pid, 'You are a partner in ' || v_ticker,
            'You hold ' || to_char(v_units, 'FM999,999,999,990') || ' shares of ' || trim(p_name) || '.', '/trade/' || v_ticker);
  end loop;
  if v_partner_units >= p_total_shares then
    raise exception 'Partners cannot hold all of the shares. The founder keeps the rest.';
  end if;

  update public.wallets set balance = balance - v_deposit where user_id = p_owner;
  insert into public.company_holdings (company_id, user_id, units, cost_basis)
  values (v_id, p_owner, p_total_shares - v_partner_units, v_deposit);
  insert into public.transactions (user_id, type, amount, status, reference, description, metadata)
  values (p_owner, 'investment', v_deposit, 'completed', public.new_ref('CAP'),
          'Capital deposit for ' || v_ticker || ' (100% of the initial share value)',
          jsonb_build_object('kind', 'company_deposit', 'company_id', v_id));

  insert into public.company_prices (company_id, price, volume) values (v_id, round(p_initial_price, 4), 0);
  insert into public.company_events (company_id, kind, amount, note)
  values (v_id, 'registered', v_deposit,
          trim(p_name) || ' registered as ' || v_ticker || ' with a capital deposit' ||
          case when v_count > 0 then ' and ' || v_count || ' partner(s)' else '' end || '. Waiting in the listing queue.');

  perform public.make_company_contract(v_id);

  insert into public.notifications (user_id, title, body, href)
  values (p_owner, v_ticker || ' is in the listing queue',
          'Your capital deposit is in. The market lists ' || trim(p_name) || ' shortly.', '/companies');
  return v_id;
end;
$$;

revoke execute on function public.core_register_company(uuid, text, text, text, text, numeric, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.core_register_company(uuid, text, text, text, text, numeric, numeric, jsonb) to service_role;

create or replace function public.register_company(
  p_name text,
  p_ticker text,
  p_sector text,
  p_description text,
  p_initial_price numeric,
  p_total_shares numeric,
  p_partners jsonb default '[]'::jsonb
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
  return public.core_register_company(auth.uid(), p_name, p_ticker, p_sector, p_description, p_initial_price, p_total_shares, p_partners);
end;
$$;

revoke execute on function public.register_company(text, text, text, text, numeric, numeric, jsonb) from public, anon;
grant execute on function public.register_company(text, text, text, text, numeric, numeric, jsonb) to authenticated;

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
