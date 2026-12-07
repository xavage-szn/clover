-- Platform fees and revenue.
--   deposits 0.5%        taken from the amount paid in
--   withdrawals 1.5%     taken from the amount paid out
--   listing fee 10%      equity raises are listed 10% above the farmer's ask. When the raise closes, the
--                        markup is taken from the pool, so the project starts with exactly the ask
--   settlement fee 10%   taken from what each party receives when a project settles
--   loan fee 1.5%        taken from the amount the borrower receives
--   share fee 1.8%       Clover keeps 1.8% of the shares a company puts on offer, as shares
-- Fees from money are credited to the admin's wallet and recorded in platform_fees.

alter table public.platform_settings
  add column if not exists fee_deposit_pct numeric(6, 3) not null default 0.5,
  add column if not exists fee_withdrawal_pct numeric(6, 3) not null default 1.5,
  add column if not exists fee_listing_pct numeric(6, 3) not null default 10,
  add column if not exists fee_settlement_pct numeric(6, 3) not null default 10,
  add column if not exists fee_loan_pct numeric(6, 3) not null default 1.5,
  add column if not exists fee_shares_pct numeric(6, 3) not null default 1.8;

alter table public.listings
  add column if not exists ask_amount numeric(16, 2),
  add column if not exists listing_fee_charged_at timestamptz;

create table if not exists public.platform_fees (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('deposit', 'withdrawal', 'listing', 'settlement', 'loan', 'shares')),
  amount numeric(16, 2) not null default 0,
  units numeric(18, 4),
  user_id uuid references public.profiles(id) on delete set null,
  listing_id uuid references public.listings(id) on delete set null,
  company_id uuid references public.companies(id) on delete set null,
  loan_id uuid references public.loans(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists platform_fees_kind_idx on public.platform_fees(kind, created_at desc);
create index if not exists platform_fees_created_idx on public.platform_fees(created_at desc);

alter table public.platform_fees enable row level security;
drop policy if exists "platform_fees_admin_read" on public.platform_fees;
create policy "platform_fees_admin_read" on public.platform_fees for select using (public.is_admin());

grant all on public.platform_fees to service_role;
grant select on public.platform_fees to authenticated;

-- The current rate for a kind of fee, in percent.
create or replace function public.fee_pct(p_kind text)
returns numeric
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v numeric;
begin
  select case p_kind
           when 'deposit' then fee_deposit_pct
           when 'withdrawal' then fee_withdrawal_pct
           when 'listing' then fee_listing_pct
           when 'settlement' then fee_settlement_pct
           when 'loan' then fee_loan_pct
           when 'shares' then fee_shares_pct
         end
    into v from public.platform_settings where id = 1;
  return coalesce(v, case p_kind
    when 'deposit' then 0.5 when 'withdrawal' then 1.5 when 'listing' then 10
    when 'settlement' then 10 when 'loan' then 1.5 when 'shares' then 1.8 else 0 end);
end;
$$;

-- Whoever receives the platform's revenue: the first admin account.
create or replace function public.treasury_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.profiles where role = 'admin' order by created_at asc limit 1;
$$;

-- Records a fee and credits the money to the treasury wallet. Share fees are kept as shares instead.
create or replace function public.take_fee(
  p_kind text,
  p_amount numeric,
  p_user uuid default null,
  p_listing uuid default null,
  p_company uuid default null,
  p_loan uuid default null,
  p_note text default null,
  p_units numeric default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t uuid := public.treasury_id();
begin
  if coalesce(p_amount, 0) <= 0 and coalesce(p_units, 0) <= 0 then
    return;
  end if;
  insert into public.platform_fees (kind, amount, units, user_id, listing_id, company_id, loan_id, note)
  values (p_kind, coalesce(p_amount, 0), p_units, p_user, p_listing, p_company, p_loan, p_note);

  if p_kind <> 'shares' and v_t is not null and p_amount > 0 then
    insert into public.wallets (user_id) values (v_t) on conflict (user_id) do nothing;
    update public.wallets set balance = balance + p_amount where user_id = v_t;
  end if;
end;
$$;

revoke execute on function public.take_fee(text, numeric, uuid, uuid, uuid, uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.take_fee(text, numeric, uuid, uuid, uuid, uuid, text, numeric) to service_role;
grant execute on function public.fee_pct(text) to anon, authenticated, service_role;
grant execute on function public.treasury_id() to service_role;

-- Equity raises are listed 10% above the farmer's ask. Loans and company shares are not marked up.
create or replace function public.trg_listing_markup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.funding_model = 'equity' and new.company_id is null and new.ask_amount is null then
    new.ask_amount := new.amount_requested;
    new.amount_requested := round(new.amount_requested * (1 + public.fee_pct('listing') / 100), 2);
  end if;
  return new;
end;
$$;

drop trigger if exists listings_markup on public.listings;
create trigger listings_markup before insert on public.listings
  for each row execute function public.trg_listing_markup();

-- ─────────────────────────────────────────────────────────────────────────────
-- Money functions with fees
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.credit_wallet(
  p_user_id uuid,
  p_amount numeric,
  p_reference text,
  p_description text default 'Wallet deposit'
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fee numeric;
begin
  if exists (select 1 from public.transactions t where t.reference = p_reference) then
    return false;
  end if;

  -- Clover keeps a small fee from every deposit. The wallet is credited with the rest.
  v_fee := round(p_amount * public.fee_pct('deposit') / 100, 2);

  update public.wallets
  set balance = balance + (p_amount - v_fee)
  where user_id = p_user_id;

  if not found then
    raise exception 'Wallet not found for user %', p_user_id;
  end if;

  insert into public.transactions (user_id, type, amount, status, reference, description, metadata)
  values (p_user_id, 'deposit', p_amount - v_fee, 'completed', p_reference, p_description,
          jsonb_build_object('source', 'paystack', 'gross', p_amount, 'fee', v_fee));

  perform public.take_fee('deposit', v_fee, p_user_id, null, null, null, 'Deposit fee');

  return true;
end;
$$;

create or replace function public.request_withdrawal(
  p_amount numeric,
  p_bank text,
  p_account text,
  p_account_name text
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_balance numeric;
  v_id uuid;
  v_ref text;
  v_fee numeric;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_amount is null or p_amount < 1000 then
    raise exception 'The smallest withdrawal is 1,000';
  end if;
  if p_bank is null or length(trim(p_bank)) < 2 then
    raise exception 'Enter the bank';
  end if;
  if p_account is null or p_account !~ '^[0-9]{10}$' then
    raise exception 'Enter a 10 digit account number';
  end if;
  if p_account_name is null or length(trim(p_account_name)) < 2 then
    raise exception 'Enter the name on the account';
  end if;

  -- Only the available balance can leave. Money in escrow stays where it is.
  select balance into v_balance from public.wallets where user_id = auth.uid() for update;
  if v_balance is null or v_balance < p_amount then
    raise exception 'Your available balance is %. You cannot withdraw more than that.', coalesce(v_balance, 0);
  end if;

  v_ref := public.new_ref('WDR');
  -- The wallet pays the full amount. Clover keeps a fee and the bank receives the rest.
  v_fee := round(p_amount * public.fee_pct('withdrawal') / 100, 2);
  update public.wallets set balance = balance - p_amount where user_id = auth.uid();
  insert into public.withdrawals (user_id, amount, bank_name, account_number, account_name, reference)
  values (auth.uid(), p_amount - v_fee, trim(p_bank), p_account, trim(p_account_name), v_ref)
  returning id into v_id;

  insert into public.transactions (user_id, type, amount, status, reference, description, metadata)
  values (auth.uid(), 'investment', p_amount, 'completed', v_ref,
          'Withdrawal to ' || trim(p_bank) || ' ending ' || right(p_account, 4),
          jsonb_build_object('kind', 'withdrawal', 'withdrawal_id', v_id, 'fee', v_fee, 'sent', p_amount - v_fee));

  perform public.take_fee('withdrawal', v_fee, auth.uid(), null, null, null, 'Withdrawal fee');

  insert into public.notifications (user_id, title, body, href)
  values (auth.uid(), 'Withdrawal on its way',
          (p_amount - v_fee) || ' (after a ' || v_fee || ' fee) is being sent to ' || trim(p_bank) || ' ending ' || right(p_account, 4) || '.',
          '/portfolio/withdraw');
  return v_id;
end;
$$;

create or replace function public.start_loan(
  p_listing_id uuid,
  p_offer_id uuid,
  p_lender_id uuid,
  p_principal numeric,
  p_rate numeric,
  p_months integer,
  p_bank text,
  p_account text,
  p_account_name text
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_minutes integer;
  v_months integer := greatest(coalesce(p_months, 1), 1);
  v_id uuid;
  v_fee numeric;
begin
  select * into v_l from public.listings where id = p_listing_id;
  if not found then
    raise exception 'Opportunity not found';
  end if;
  v_minutes := greatest(1, round(v_l.duration_minutes * v_months::numeric / greatest(v_l.duration_months, 1))::integer);

  -- The lender's money reaches the borrower minus Clover's loan fee.
  v_fee := round(p_principal * public.fee_pct('loan') / 100, 2);
  update public.wallets
  set escrow_balance = greatest(escrow_balance - p_principal, 0),
      balance = balance + (p_principal - v_fee)
  where user_id = v_l.farmer_id;
  update public.listings set pool_value = greatest(pool_value - p_principal, 0) where id = p_listing_id;

  insert into public.loans (listing_id, offer_id, borrower_id, lender_id, principal, rate_pct, term_months, term_minutes,
                            total_due, repay_bank_name, repay_account_number, repay_account_name, due_at)
  values (p_listing_id, p_offer_id, v_l.farmer_id, p_lender_id, p_principal, p_rate, v_months, v_minutes,
          round(p_principal * (1 + p_rate / 100), 2), p_bank, p_account, p_account_name,
          now() + make_interval(mins => v_minutes))
  returning id into v_id;

  perform public.take_fee('loan', v_fee, v_l.farmer_id, p_listing_id, null, v_id, 'Loan fee, taken from the amount the borrower received');

  insert into public.notifications (user_id, title, body, href)
  values (v_l.farmer_id, 'Loan started',
          'You borrowed ' || p_principal || ' (you received ' || (p_principal - v_fee) || ' after the loan fee) at ' || p_rate || '% on "' || v_l.title || '". Track repayment on the loan dashboard.',
          '/listings/' || p_listing_id::text || '/loan'),
         (p_lender_id, 'Loan started',
          'Your ' || p_principal || ' loan to "' || v_l.title || '" at ' || p_rate || '% has started.',
          '/listings/' || p_listing_id::text || '/loan');
  return v_id;
end;
$$;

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
  v_fee numeric := 0;
  v_fee_pct numeric := public.fee_pct('settlement');
  v_left numeric;
  v_fee_f numeric;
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
    v_fee := 0;
    v_owed := public.settlement_entitlement(v_l, r);
    v_pay := least(v_owed, v_avail);
    v_avail := v_avail - v_pay;
    v_short := v_short + (v_owed - v_pay);

    if v_pay > 0 then
      -- Clover keeps a fee from what each investor receives.
      v_fee := round(v_pay * v_fee_pct / 100, 2);
      update public.wallets set balance = balance + (v_pay - v_fee) where user_id = r.investor_id;
      perform public.take_fee('settlement', v_fee, r.investor_id, p_listing_id, null, null, 'Settlement fee on an investor payout');
      insert into public.transactions (user_id, type, amount, status, reference, description, listing_id, metadata)
      values (r.investor_id, 'investment_return', v_pay - v_fee, 'completed',
              'SET-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
              'Settlement of ' || v_l.title, p_listing_id,
              jsonb_build_object('kind', 'settlement', 'invested', r.amount, 'owed', v_owed, 'gross', v_pay, 'fee', v_fee));
    end if;
    update public.investments set status = 'completed', settled_amount = v_pay where id = r.id;
    insert into public.notifications (user_id, title, body, href)
    values (r.investor_id,
            case when v_pay >= v_owed - 0.005 then 'Settled in full' else 'Settled in part' end,
            case when v_pay >= v_owed - 0.005
              then '"' || v_l.title || '" settled. You received ' || (v_pay - v_fee) || ' (after a ' || v_fee || ' Clover fee) for ' || r.amount || ' invested.'
              else '"' || v_l.title || '" settled short. You received ' || (v_pay - v_fee) || ' (after a ' || v_fee || ' Clover fee) of the ' || v_owed || ' you were owed. You can raise a dispute.'
            end,
            case when v_pay >= v_owed - 0.005 then '/listings/' || p_listing_id::text
                 else '/disputes/new?listing=' || p_listing_id::text end);
    v_paid := v_paid + v_pay;
  end loop;

  -- The pool leaves the farmer's escrow. Anything investors were not owed goes back to the farmer.
  v_left := greatest(v_l.pool_value - v_paid, 0);
  v_fee_f := round(v_left * v_fee_pct / 100, 2);
  update public.wallets
  set escrow_balance = greatest(escrow_balance - v_l.pool_value, 0),
      balance = balance + (v_left - v_fee_f)
  where user_id = v_l.farmer_id;
  perform public.take_fee('settlement', v_fee_f, v_l.farmer_id, p_listing_id, null, null, 'Settlement fee on what returned to the farmer');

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
  v_fee_units numeric := 0;
  v_t uuid := public.treasury_id();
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

  -- Clover keeps a slice of every offering as shares in the company.
  v_fee_units := floor(v_units * public.fee_pct('shares') / 100);
  if v_fee_units >= 1 and v_t is not null and v_t <> p_owner and v_units - v_fee_units >= 1 then
    insert into public.company_holdings (company_id, user_id, units, cost_basis)
    values (c.id, v_t, v_fee_units, 0)
    on conflict (company_id, user_id) do update set units = public.company_holdings.units + excluded.units;
    perform public.take_fee('shares', round(v_fee_units * v_price, 2), p_owner, null, c.id, null,
      'Share fee: ' || v_fee_units || ' shares kept by Clover', v_fee_units);
    v_units := v_units - v_fee_units;
  end if;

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

-- When an equity raise closes and the project starts, the markup is taken from the pool.
-- What is left is the farmer's ask, and from here on the funds are in the investors' hands.
create or replace function public.charge_listing_fee(p_listing_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  l public.listings;
  v_pct numeric := public.fee_pct('listing');
  v_fee numeric;
begin
  select * into l from public.listings where id = p_listing_id for update;
  if not found or l.ask_amount is null or l.listing_fee_charged_at is not null then
    return 0;
  end if;

  -- The markup is the part of the pool that sits on top of the ask.
  v_fee := round(l.pool_value * (v_pct / 100) / (1 + v_pct / 100), 2);
  update public.listings
  set pool_value = greatest(pool_value - v_fee, 0), listing_fee_charged_at = now()
  where id = p_listing_id;
  if v_fee <= 0 then
    return 0;
  end if;

  update public.wallets set escrow_balance = greatest(escrow_balance - v_fee, 0) where user_id = l.farmer_id;
  perform public.take_fee('listing', v_fee, l.farmer_id, p_listing_id, null, null, 'Listing fee taken from the funds raised');

  insert into public.pool_events (listing_id, kind, amount, pool_value_after, nav_after, note)
  values (p_listing_id, 'loss', v_fee, greatest(l.pool_value - v_fee, 0),
          case when l.units_sold > 0 then greatest(l.pool_value - v_fee, 0) / l.units_sold else 0 end,
          'Clover listing fee of ' || v_fee || ' taken from the pool');
  return v_fee;
end;
$$;

revoke execute on function public.charge_listing_fee(uuid) from public, anon, authenticated;
grant execute on function public.charge_listing_fee(uuid) to service_role;

create or replace function public.trg_listing_graduate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.charge_listing_fee(new.id);
  return null;
end;
$$;

drop trigger if exists listings_graduate on public.listings;
create trigger listings_graduate after update of status on public.listings
  for each row when (old.status = 'active' and new.status = 'in_progress')
  execute function public.trg_listing_graduate();

-- The admin sends money from their own wallet to any user.
create or replace function public.admin_send_funds(p_to uuid, p_amount numeric, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_me uuid := auth.uid();
  v_ref text;
  v_id uuid;
begin
  if v_me is null or not public.is_admin() then
    raise exception 'Only an admin can send funds';
  end if;
  if p_to is null or p_to = v_me then
    raise exception 'Choose someone else to send to';
  end if;
  if p_amount is null or p_amount < 100 then
    raise exception 'The smallest transfer is 100';
  end if;
  if not exists (select 1 from public.profiles where id = p_to) then
    raise exception 'That user does not exist';
  end if;

  update public.wallets set balance = balance - p_amount where user_id = v_me and balance >= p_amount;
  if not found then
    raise exception 'Your wallet does not have enough available balance';
  end if;
  insert into public.wallets (user_id) values (p_to) on conflict (user_id) do nothing;
  update public.wallets set balance = balance + p_amount where user_id = p_to;

  v_ref := public.new_ref('ADM');
  insert into public.transactions (user_id, type, amount, status, reference, description, metadata)
  values (p_to, 'deposit', p_amount, 'completed', v_ref,
          'Sent by Clover' || case when coalesce(trim(p_note), '') = '' then '' else ': ' || trim(p_note) end,
          jsonb_build_object('source', 'admin_transfer', 'from', v_me))
  returning id into v_id;

  insert into public.notifications (user_id, title, body, href)
  values (p_to, 'Funds received', 'Clover sent ' || p_amount || ' to your wallet.', '/portfolio');

  insert into public.admin_audit_log (admin_id, action, target_type, target_id, details)
  values (v_me, 'send_funds', 'user', p_to::text, jsonb_build_object('amount', p_amount, 'note', p_note));
  return v_id;
end;
$$;

revoke execute on function public.admin_send_funds(uuid, numeric, text) from public, anon;
grant execute on function public.admin_send_funds(uuid, numeric, text) to authenticated, service_role;

-- Totals for the admin's profile: money held on the platform and revenue by stream.
create or replace function public.platform_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_t uuid := public.treasury_id();
  v_day timestamptz := now() - interval '24 hours';
  v_revenue jsonb;
begin
  select coalesce(jsonb_object_agg(kind, jsonb_build_object(
           'total', total, 'day', day, 'count', cnt, 'units', units)), '{}'::jsonb)
    into v_revenue
  from (
    select kind,
           sum(amount) as total,
           sum(amount) filter (where created_at >= v_day) as day,
           count(*) as cnt,
           sum(coalesce(units, 0)) as units
    from public.platform_fees group by kind
  ) f;

  return jsonb_build_object(
    'treasury_balance', coalesce((select balance from public.wallets where user_id = v_t), 0),
    'escrow_total', coalesce((select sum(escrow_balance) from public.wallets), 0),
    'available_total', coalesce((select sum(balance) from public.wallets where user_id is distinct from v_t), 0),
    'raising_total', coalesce((select sum(amount_raised) from public.listings where status = 'active'), 0),
    'pools_total', coalesce((select sum(pool_value) from public.listings where status = 'in_progress'), 0),
    'loans_outstanding', coalesce((select sum(principal) from public.loans where status in ('active', 'overdue')), 0),
    'revenue', v_revenue
  );
end;
$$;

revoke execute on function public.platform_overview() from public, anon, authenticated;
grant execute on function public.platform_overview() to service_role;
