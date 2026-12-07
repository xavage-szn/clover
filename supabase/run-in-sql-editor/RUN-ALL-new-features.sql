-- Clover: loans, companies, trading, contracts, lifecycle settlement and company verification
-- One file. Paste all of it into the Supabase SQL editor and press Run once.
-- Requires the earlier migrations (up to 20260109000000_message_reads.sql).

-- ==============================================================
-- 20260110000000_loans_companies_contracts
-- ==============================================================
-- Loans with negotiated rates, companies with tradable shares, and signed contracts.
-- A loan is a "fixed_gain" opportunity. Company shares are "shares" opportunities with a company_id.
-- Run after 20260109000000_message_reads.sql.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Repayment account on offers
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.offers
  add column if not exists repay_bank_name text,
  add column if not exists repay_account_number text,
  add column if not exists repay_account_name text;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Companies, holdings, trades, prices, events
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  ticker text not null unique check (ticker ~ '^[A-Z]{3,5}$'),
  sector text not null default 'Agro',
  description text not null default '',
  initial_price numeric(14, 2) not null check (initial_price > 0),
  price numeric(14, 4) not null check (price > 0),
  total_shares numeric(18, 4) not null check (total_shares >= 1000),
  market_units numeric(18, 4) not null default 0 check (market_units >= 0),
  liquidity numeric(16, 2) not null default 0 check (liquidity >= 0),
  treasury numeric(16, 2) not null default 0,
  profit_total numeric(16, 2) not null default 0,
  dividends_total numeric(16, 2) not null default 0,
  status text not null default 'registered' check (status in ('registered', 'live', 'suspended')),
  went_live_at timestamptz,
  last_tick_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists companies_owner_idx on public.companies(owner_id);

create table if not exists public.company_holdings (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  units numeric(18, 4) not null default 0 check (units >= 0),
  cost_basis numeric(16, 2) not null default 0,
  first_bought_at timestamptz not null default now(),
  dividends_received numeric(16, 2) not null default 0,
  primary key (company_id, user_id)
);
create index if not exists company_holdings_user_idx on public.company_holdings(user_id);

create table if not exists public.company_trades (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  side text not null check (side in ('buy', 'sell')),
  kind text not null check (kind in ('primary', 'market')),
  units numeric(18, 4) not null check (units > 0),
  price numeric(14, 4) not null check (price > 0),
  amount numeric(16, 2) not null check (amount > 0),
  listing_id uuid references public.listings(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists company_trades_company_idx on public.company_trades(company_id, created_at desc);
create index if not exists company_trades_user_idx on public.company_trades(user_id, created_at desc);

create table if not exists public.company_prices (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  price numeric(14, 4) not null,
  volume numeric(18, 4) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists company_prices_company_idx on public.company_prices(company_id, created_at desc);

create table if not exists public.company_events (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  kind text not null,
  amount numeric(16, 2),
  note text not null,
  created_at timestamptz not null default now()
);
create index if not exists company_events_company_idx on public.company_events(company_id, created_at desc);

alter table public.listings add column if not exists company_id uuid;

do $$ begin
  alter table public.listings
    add constraint listings_company_fk foreign key (company_id) references public.companies(id) on delete set null;
exception when duplicate_object then null;
end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Loans: one row per accepted offer, each with its own rate and repayment account
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  offer_id uuid references public.offers(id) on delete set null,
  borrower_id uuid not null references public.profiles(id) on delete cascade,
  lender_id uuid not null references public.profiles(id) on delete cascade,
  principal numeric(14, 2) not null check (principal > 0),
  rate_pct numeric(6, 2) not null check (rate_pct >= 0),
  term_months integer not null check (term_months > 0),
  term_minutes integer not null check (term_minutes > 0),
  total_due numeric(14, 2) not null,
  repay_bank_name text,
  repay_account_number text,
  repay_account_name text,
  status text not null default 'active' check (status in ('active', 'overdue', 'repaid')),
  started_at timestamptz not null default now(),
  due_at timestamptz not null,
  repaid_at timestamptz,
  repaid_amount numeric(14, 2),
  created_at timestamptz not null default now()
);
create index if not exists loans_listing_idx on public.loans(listing_id);
create index if not exists loans_borrower_idx on public.loans(borrower_id);
create index if not exists loans_lender_idx on public.loans(lender_id);
create index if not exists loans_due_idx on public.loans(due_at) where status <> 'repaid';

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Contracts
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.contracts (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  kind text not null check (kind in ('investment', 'loan', 'company', 'shares')),
  investor_id uuid not null references public.profiles(id) on delete cascade,
  counterparty_id uuid references public.profiles(id) on delete set null,
  business_name text not null,
  representative_name text not null,
  title text not null,
  amount numeric(16, 2) not null default 0,
  listing_id uuid references public.listings(id) on delete set null,
  company_id uuid references public.companies(id) on delete set null,
  source_id uuid,
  terms jsonb not null default '[]'::jsonb,
  signed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists contracts_investor_idx on public.contracts(investor_id, created_at desc);
create index if not exists contracts_counterparty_idx on public.contracts(counterparty_id, created_at desc);
create index if not exists contracts_source_idx on public.contracts(source_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Row level security
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.companies enable row level security;
alter table public.company_holdings enable row level security;
alter table public.company_trades enable row level security;
alter table public.company_prices enable row level security;
alter table public.company_events enable row level security;
alter table public.loans enable row level security;
alter table public.contracts enable row level security;

drop policy if exists "companies_read" on public.companies;
create policy "companies_read" on public.companies for select using (true);
drop policy if exists "company_prices_read" on public.company_prices;
create policy "company_prices_read" on public.company_prices for select using (true);
drop policy if exists "company_events_read" on public.company_events;
create policy "company_events_read" on public.company_events for select using (true);
drop policy if exists "company_trades_read" on public.company_trades;
create policy "company_trades_read" on public.company_trades for select to authenticated using (true);
drop policy if exists "company_holdings_read" on public.company_holdings;
create policy "company_holdings_read" on public.company_holdings for select to authenticated using (
  user_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.companies c where c.id = company_holdings.company_id and c.owner_id = auth.uid())
);
drop policy if exists "loans_read" on public.loans;
create policy "loans_read" on public.loans for select to authenticated using (
  borrower_id = auth.uid() or lender_id = auth.uid() or public.is_admin()
);
drop policy if exists "contracts_read" on public.contracts;
create policy "contracts_read" on public.contracts for select to authenticated using (
  investor_id = auth.uid() or counterparty_id = auth.uid() or public.is_admin()
);

-- Live charts: let the browser hear about new prices.
do $$ begin
  alter publication supabase_realtime add table public.company_prices;
exception when others then null;
end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Guards: company shares are bought as shares, never through offers or plain investments
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.guard_company_listing()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.listings l where l.id = new.listing_id and l.company_id is not null) then
    raise exception 'Company shares are bought as shares from the trade page or the share offering, not as an offer.';
  end if;
  return new;
end;
$$;

drop trigger if exists offers_guard_company on public.offers;
create trigger offers_guard_company before insert on public.offers
  for each row execute function public.guard_company_listing();
drop trigger if exists investments_guard_company on public.investments;
create trigger investments_guard_company before insert on public.investments
  for each row execute function public.guard_company_listing();

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. Loan money
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.new_ref(p_prefix text)
returns text
language sql
set search_path = public, extensions
as $$
  select p_prefix || '-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6));
$$;

-- Called once an offer on a loan is accepted: the principal reaches the business as spendable money.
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
begin
  select * into v_l from public.listings where id = p_listing_id;
  if not found then
    raise exception 'Opportunity not found';
  end if;
  v_minutes := greatest(1, round(v_l.duration_minutes * v_months::numeric / greatest(v_l.duration_months, 1))::integer);

  update public.wallets
  set escrow_balance = greatest(escrow_balance - p_principal, 0),
      balance = balance + p_principal
  where user_id = v_l.farmer_id;
  update public.listings set pool_value = greatest(pool_value - p_principal, 0) where id = p_listing_id;

  insert into public.loans (listing_id, offer_id, borrower_id, lender_id, principal, rate_pct, term_months, term_minutes,
                            total_due, repay_bank_name, repay_account_number, repay_account_name, due_at)
  values (p_listing_id, p_offer_id, v_l.farmer_id, p_lender_id, p_principal, p_rate, v_months, v_minutes,
          round(p_principal * (1 + p_rate / 100), 2), p_bank, p_account, p_account_name,
          now() + make_interval(mins => v_minutes))
  returning id into v_id;

  insert into public.notifications (user_id, title, body, href)
  values (v_l.farmer_id, 'Loan started',
          'You borrowed ' || p_principal || ' at ' || p_rate || '% on "' || v_l.title || '". Track repayment on the loan dashboard.',
          '/listings/' || p_listing_id::text || '/loan'),
         (p_lender_id, 'Loan started',
          'Your ' || p_principal || ' loan to "' || v_l.title || '" at ' || p_rate || '% has started.',
          '/listings/' || p_listing_id::text || '/loan');
  return v_id;
end;
$$;

revoke execute on function public.start_loan(uuid, uuid, uuid, numeric, numeric, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.start_loan(uuid, uuid, uuid, numeric, numeric, integer, text, text, text) to service_role;

-- Repays one loan: principal plus interest goes from the business to the lender.
-- p_mint lets the simulation top up a bot business that has not earned enough yet.
create or replace function public.settle_loan(p_loan_id uuid, p_mint boolean default false)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_loan public.loans;
  v_l public.listings;
  v_bal numeric;
  v_dest text;
begin
  select * into v_loan from public.loans where id = p_loan_id for update;
  if not found then
    raise exception 'Loan not found';
  end if;
  if v_loan.status = 'repaid' then
    raise exception 'This loan is already repaid';
  end if;
  select * into v_l from public.listings where id = v_loan.listing_id;

  select balance into v_bal from public.wallets where user_id = v_loan.borrower_id for update;
  v_bal := coalesce(v_bal, 0);
  if v_bal < v_loan.total_due then
    if p_mint then
      update public.wallets set balance = balance + (v_loan.total_due - v_bal) where user_id = v_loan.borrower_id;
    else
      raise exception 'Insufficient wallet balance. You need % to repay this loan.', v_loan.total_due;
    end if;
  end if;

  update public.wallets set balance = balance - v_loan.total_due where user_id = v_loan.borrower_id;
  update public.wallets set balance = balance + v_loan.total_due where user_id = v_loan.lender_id;

  update public.loans
  set status = 'repaid', repaid_at = now(), repaid_amount = v_loan.total_due
  where id = p_loan_id;

  v_dest := case when v_loan.repay_account_number is not null
    then coalesce(v_loan.repay_bank_name, 'bank') || ' ending ' || right(v_loan.repay_account_number, 4)
    else 'wallet' end;

  insert into public.transactions (user_id, type, amount, status, reference, description, listing_id, metadata)
  values (v_loan.lender_id, 'investment_return', v_loan.total_due, 'completed', public.new_ref('LRP'),
          'Loan repayment from "' || v_l.title || '" (sent to ' || v_dest || ')', v_loan.listing_id,
          jsonb_build_object('kind', 'loan_repayment', 'loan_id', p_loan_id, 'principal', v_loan.principal, 'rate', v_loan.rate_pct)),
         (v_loan.borrower_id, 'investment', v_loan.total_due, 'completed', public.new_ref('LPY'),
          'Loan repayment for "' || v_l.title || '"', v_loan.listing_id,
          jsonb_build_object('kind', 'loan_payment', 'loan_id', p_loan_id));

  insert into public.notifications (user_id, title, body, href)
  values (v_loan.lender_id, 'Loan repaid',
          'You received ' || v_loan.total_due || ' for your loan to "' || v_l.title || '" (' || v_dest || ').',
          '/listings/' || v_loan.listing_id::text || '/loan'),
         (v_loan.borrower_id, 'Loan repaid',
          'You repaid ' || v_loan.total_due || ' on "' || v_l.title || '".',
          '/listings/' || v_loan.listing_id::text || '/loan');

  update public.investments i
  set status = 'completed', settled_amount = coalesce(settled_amount, 0) + v_loan.total_due
  where i.listing_id = v_loan.listing_id and i.investor_id = v_loan.lender_id and i.status = 'active'
    and not exists (
      select 1 from public.loans x
      where x.listing_id = v_loan.listing_id and x.lender_id = v_loan.lender_id and x.status <> 'repaid'
    );

  if not exists (select 1 from public.loans x where x.listing_id = v_loan.listing_id and x.status <> 'repaid') then
    update public.listings
    set status = 'matured', settled_at = now(), pool_value = 0
    where id = v_loan.listing_id and status = 'in_progress';
  end if;

  return v_loan.total_due;
end;
$$;

revoke execute on function public.settle_loan(uuid, boolean) from public, anon, authenticated;
grant execute on function public.settle_loan(uuid, boolean) to service_role;

-- A borrower repays from the loan dashboard.
create or replace function public.repay_loan(p_loan_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_borrower uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select borrower_id into v_borrower from public.loans where id = p_loan_id;
  if v_borrower is null or v_borrower <> auth.uid() then
    raise exception 'Only the borrower can repay this loan';
  end if;
  return public.settle_loan(p_loan_id, false);
end;
$$;

revoke execute on function public.repay_loan(uuid) from public, anon;
grant execute on function public.repay_loan(uuid) to authenticated;

-- Loans past their due date are flagged, so lenders and borrowers can see them.
create or replace function public.mark_overdue_loans()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
  r record;
begin
  for r in
    update public.loans set status = 'overdue'
    where status = 'active' and due_at < now()
    returning id, listing_id, borrower_id, lender_id, total_due
  loop
    v_count := v_count + 1;
    insert into public.notifications (user_id, title, body, href)
    values (r.borrower_id, 'Loan overdue', 'A loan of ' || r.total_due || ' is past its due date. Repay it from the loan dashboard.',
            '/listings/' || r.listing_id::text || '/loan'),
           (r.lender_id, 'Loan overdue', 'A loan repayment of ' || r.total_due || ' is overdue.',
            '/listings/' || r.listing_id::text || '/loan');
  end loop;
  return v_count;
end;
$$;

revoke execute on function public.mark_overdue_loans() from public, anon, authenticated;
grant execute on function public.mark_overdue_loans() to service_role;

-- The investor sets where the repayment goes when sending a loan offer.
create or replace function public.create_loan_offer(
  p_listing_id uuid,
  p_amount numeric,
  p_rate numeric,
  p_duration_months integer,
  p_message text,
  p_bank text,
  p_account text,
  p_account_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_model public.funding_model;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select funding_model into v_model from public.listings where id = p_listing_id;
  if v_model is null or v_model <> 'fixed_gain' then
    raise exception 'This opportunity is not a loan';
  end if;
  if p_bank is null or length(trim(p_bank)) < 2 then
    raise exception 'Enter the bank where your repayment should go';
  end if;
  if p_account is null or p_account !~ '^[0-9]{10}$' then
    raise exception 'Enter a 10 digit repayment account number';
  end if;
  if p_account_name is null or length(trim(p_account_name)) < 2 then
    raise exception 'Enter the name on the repayment account';
  end if;
  if p_rate is null or p_rate < 0.5 or p_rate > 100 then
    raise exception 'The interest rate must be between 0.5 and 100 percent';
  end if;

  v_id := public.create_offer(p_listing_id, p_amount, null, p_rate, p_duration_months, p_message);
  update public.offers
  set repay_bank_name = trim(p_bank), repay_account_number = p_account, repay_account_name = trim(p_account_name)
  where id = v_id;
  return v_id;
end;
$$;

revoke execute on function public.create_loan_offer(uuid, numeric, numeric, integer, text, text, text, text) from public, anon;
grant execute on function public.create_loan_offer(uuid, numeric, numeric, integer, text, text, text, text) to authenticated;

-- Simulation: a bot lender offers a loan to a real farmer, who then answers it in the messenger.
create or replace function public.sim_offer_loan(
  p_listing_id uuid,
  p_lender_id uuid,
  p_amount numeric,
  p_rate numeric,
  p_months integer,
  p_message text,
  p_bank text,
  p_account text,
  p_account_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_l public.listings;
  v_bal numeric;
  v_id uuid;
begin
  select * into v_l from public.listings where id = p_listing_id for update;
  if not found or v_l.status <> 'active' or v_l.funding_model <> 'fixed_gain' then
    raise exception 'This opportunity is not open for loan offers';
  end if;
  if exists (select 1 from public.offers o where o.listing_id = p_listing_id and o.investor_id = p_lender_id and o.status in ('pending', 'countered')) then
    raise exception 'already has an open offer';
  end if;
  select balance into v_bal from public.wallets where user_id = p_lender_id for update;
  if v_bal is null or v_bal < p_amount then
    raise exception 'Insufficient wallet balance';
  end if;
  update public.wallets
  set balance = balance - p_amount, escrow_balance = escrow_balance + p_amount, mediation_balance = mediation_balance + p_amount
  where user_id = p_lender_id;
  insert into public.offers (listing_id, investor_id, farmer_id, amount, fixed_gain_rate, duration_months, status,
                             latest_message, updated_by, reserved_amount, repay_bank_name, repay_account_number, repay_account_name)
  values (p_listing_id, p_lender_id, v_l.farmer_id, p_amount, p_rate, greatest(p_months, 1), 'pending',
          p_message, p_lender_id, p_amount, p_bank, p_account, p_account_name)
  returning id into v_id;
  insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
  values (v_id, p_lender_id, p_message,
          jsonb_build_object('amount', p_amount, 'fixed_gain_rate', p_rate, 'duration_months', greatest(p_months, 1), 'status', 'pending'));
  insert into public.notifications (user_id, title, body, href)
  values (v_l.farmer_id, 'New loan offer', 'A lender offered ' || p_amount || ' at ' || p_rate || '% for "' || v_l.title || '".',
          '/messages/' || v_id::text);
  return v_id;
end;
$$;

revoke execute on function public.sim_offer_loan(uuid, uuid, numeric, numeric, integer, text, text, text, text) from public, anon, authenticated;
grant execute on function public.sim_offer_loan(uuid, uuid, numeric, numeric, integer, text, text, text, text) to service_role;

-- Simulation: a bot lender and a bot business agree a loan straight away. The negotiation is recorded.
create or replace function public.sim_make_loan(
  p_listing_id uuid,
  p_lender_id uuid,
  p_amount numeric,
  p_rate numeric,
  p_months integer,
  p_bank text,
  p_account text,
  p_account_name text,
  p_ask_rate numeric
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_taken numeric;
  v_offer uuid;
  v_loan uuid;
begin
  select * into v_l from public.listings where id = p_listing_id;
  if not found or v_l.funding_model <> 'fixed_gain' then
    raise exception 'This opportunity is not a loan';
  end if;
  v_taken := public.apply_investment(p_listing_id, p_lender_id, p_amount, true, null);
  insert into public.offers (listing_id, investor_id, farmer_id, amount, fixed_gain_rate, duration_months, status,
                             latest_message, updated_by, reserved_amount, repay_bank_name, repay_account_number, repay_account_name)
  values (p_listing_id, p_lender_id, v_l.farmer_id, v_taken, p_rate, greatest(p_months, 1), 'accepted',
          'Agreed. Funds released.', v_l.farmer_id, 0, p_bank, p_account, p_account_name)
  returning id into v_offer;
  insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
  values (v_offer, p_lender_id,
          'I can lend ' || v_taken || ' at ' || p_rate || '% (you asked for ' || p_ask_rate || '%).',
          jsonb_build_object('amount', v_taken, 'fixed_gain_rate', p_rate, 'status', 'pending')),
         (v_offer, v_l.farmer_id, 'Accepted. Thank you for backing us.',
          jsonb_build_object('amount', v_taken, 'fixed_gain_rate', p_rate, 'status', 'accepted'));
  v_loan := public.start_loan(p_listing_id, v_offer, p_lender_id, v_taken, p_rate, p_months, p_bank, p_account, p_account_name);
  return v_loan;
end;
$$;

revoke execute on function public.sim_make_loan(uuid, uuid, numeric, numeric, integer, text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.sim_make_loan(uuid, uuid, numeric, numeric, integer, text, text, text, numeric) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3b. Accepting a loan offer starts the loan; matured loan projects have nothing left to settle
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.respond_offer(
  p_offer_id uuid,
  p_action text,
  p_amount numeric,
  p_equity_offered numeric,
  p_fixed_gain_rate numeric,
  p_duration_months integer,
  p_message text
)
returns public.offer_status
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_offer public.offers;
  v_listing public.listings;
  v_counterparty uuid;
  v_snapshot jsonb;
  v_reserved numeric;
  v_remaining numeric;
  v_new_amount numeric;
  v_diff numeric;
  v_balance numeric;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_offer from public.offers o where o.id = p_offer_id for update;
  if not found then
    raise exception 'Offer not found';
  end if;
  if auth.uid() not in (v_offer.investor_id, v_offer.farmer_id) then
    raise exception 'You are not part of this negotiation';
  end if;
  if v_offer.status not in ('pending', 'countered') then
    raise exception 'This negotiation has already ended';
  end if;

  select * into v_listing from public.listings l where l.id = v_offer.listing_id for update;
  v_counterparty := case when auth.uid() = v_offer.investor_id then v_offer.farmer_id else v_offer.investor_id end;
  v_reserved := coalesce(v_offer.reserved_amount, v_offer.amount);
  v_remaining := v_listing.amount_requested - v_listing.amount_raised;

  if p_action = 'accept' then
    if v_offer.updated_by = auth.uid() then
      raise exception 'Wait for the other party to respond to your latest terms';
    end if;
    if v_listing.status <> 'active' then
      raise exception 'This opportunity is no longer raising funds';
    end if;
    if v_offer.amount > v_remaining then
      raise exception 'This amount is more than the farm still needs (% remaining). Adjust the amount first.', v_remaining;
    end if;

    v_diff := v_offer.amount - v_reserved;
    if v_diff <> 0 then
      select balance into v_balance from public.wallets w where w.user_id = v_offer.investor_id for update;
      if v_diff > 0 and v_balance < v_diff then
        raise exception 'The investor needs % more in their wallet to cover the agreed amount', v_diff;
      end if;
      update public.wallets
      set balance = balance - v_diff,
          escrow_balance = escrow_balance + v_diff,
          mediation_balance = mediation_balance + v_diff
      where user_id = v_offer.investor_id;
    end if;

    update public.offers
    set status = 'accepted', latest_message = coalesce(p_message, latest_message),
        updated_by = auth.uid(), reserved_amount = 0
    where id = p_offer_id;

    -- The reserved money leaves the investor's escrow and goes into the project.
    update public.wallets
    set escrow_balance = greatest(escrow_balance - v_offer.amount, 0),
        mediation_balance = greatest(mediation_balance - v_offer.amount, 0)
    where user_id = v_offer.investor_id;

    perform public.apply_investment(
      v_offer.listing_id, v_offer.investor_id, v_offer.amount, false,
      case when v_listing.funding_model = 'equity' then v_offer.equity_offered else null end
    );

    -- A loan keeps its own rate and repayment account, so each lender gets their own contract.
    if v_listing.funding_model = 'fixed_gain' then
      perform public.start_loan(
        v_offer.listing_id, p_offer_id, v_offer.investor_id, v_offer.amount,
        coalesce(v_offer.fixed_gain_rate, v_listing.fixed_gain_rate, 0), v_offer.duration_months,
        v_offer.repay_bank_name, v_offer.repay_account_number, v_offer.repay_account_name
      );
    end if;

    if p_message is not null and length(trim(p_message)) > 0 then
      insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
      values (p_offer_id, auth.uid(), p_message,
              jsonb_build_object('amount', v_offer.amount, 'status', 'accepted'));
    end if;

    insert into public.notifications (user_id, title, body, href)
    values (v_counterparty, 'Offer accepted',
            'An offer of ' || v_offer.amount || ' on "' || v_listing.title || '" was accepted.',
            '/messages/' || p_offer_id::text);

    return 'accepted';
  end if;

  if p_action = 'reject' then
    update public.offers
    set status = 'rejected', latest_message = coalesce(p_message, latest_message),
        updated_by = auth.uid(), reserved_amount = 0
    where id = p_offer_id;

    update public.wallets
    set balance = balance + v_reserved,
        escrow_balance = greatest(escrow_balance - v_reserved, 0),
        mediation_balance = greatest(mediation_balance - v_reserved, 0)
    where user_id = v_offer.investor_id;

    if p_message is not null and length(trim(p_message)) > 0 then
      insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
      values (p_offer_id, auth.uid(), p_message, jsonb_build_object('status', 'rejected'));
    end if;

    insert into public.notifications (user_id, title, body, href)
    values (v_counterparty, 'Offer rejected',
            'An offer on "' || v_listing.title || '" was rejected and funds were returned.',
            '/messages/' || p_offer_id::text);

    return 'rejected';
  end if;

  if p_action = 'counter' then
    v_new_amount := coalesce(p_amount, v_offer.amount);
    if v_new_amount < 1000 then
      raise exception 'The amount must be at least 1000';
    end if;
    if v_new_amount > v_remaining then
      raise exception 'The farm only needs % more, so the amount cannot be higher', v_remaining;
    end if;
    if p_message is null or length(trim(p_message)) < 2 then
      raise exception 'Include a message with your counter-offer';
    end if;
    if v_listing.funding_model = 'equity'
       and coalesce(p_equity_offered, v_offer.equity_offered, 0) >
           greatest(coalesce(v_listing.equity_offered, 0) - v_listing.stake_sold, 0) + 0.0005 then
      raise exception 'Only % percent of the stake is left to sell',
        greatest(coalesce(v_listing.equity_offered, 0) - v_listing.stake_sold, 0);
    end if;

    if auth.uid() = v_offer.investor_id and v_new_amount <> v_reserved then
      v_diff := v_new_amount - v_reserved;
      select balance into v_balance from public.wallets w where w.user_id = v_offer.investor_id for update;
      if v_diff > 0 and v_balance < v_diff then
        raise exception 'Insufficient wallet balance to raise the offer. Fund your wallet first.';
      end if;
      update public.wallets
      set balance = balance - v_diff,
          escrow_balance = escrow_balance + v_diff,
          mediation_balance = mediation_balance + v_diff
      where user_id = v_offer.investor_id;
      v_reserved := v_new_amount;
    end if;

    update public.offers
    set status = 'countered',
        amount = v_new_amount,
        equity_offered = coalesce(p_equity_offered, equity_offered),
        fixed_gain_rate = coalesce(p_fixed_gain_rate, fixed_gain_rate),
        duration_months = coalesce(p_duration_months, duration_months),
        latest_message = p_message,
        updated_by = auth.uid(),
        reserved_amount = v_reserved
    where id = p_offer_id;

    v_snapshot := jsonb_build_object(
      'amount', v_new_amount,
      'equity_offered', coalesce(p_equity_offered, v_offer.equity_offered),
      'fixed_gain_rate', coalesce(p_fixed_gain_rate, v_offer.fixed_gain_rate),
      'duration_months', coalesce(p_duration_months, v_offer.duration_months),
      'status', 'countered'
    );

    insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
    values (p_offer_id, auth.uid(), p_message, v_snapshot);

    insert into public.notifications (user_id, title, body, href)
    values (v_counterparty, 'Offer adjusted',
            'Terms were adjusted on an offer for "' || v_listing.title || '".',
            '/messages/' || p_offer_id::text);

    return 'countered';
  end if;

  raise exception 'Unknown offer action';
end;
$$;

revoke execute on function public.respond_offer(uuid, text, numeric, numeric, numeric, integer, text) from public, anon;
grant execute on function public.respond_offer(uuid, text, numeric, numeric, numeric, integer, text) to authenticated;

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

-- Profit earned by the company: part is paid out as dividends (longer holders earn more per share),
-- the rest is reinvested into the company, which lifts the value of every share.
create or replace function public.apply_company_profit(p_company_id uuid, p_profit numeric)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  c public.companies;
  v_div numeric := 0;
  v_retained numeric;
  v_weight numeric;
  v_mcap numeric;
  v_new numeric;
  v_share numeric;
  r record;
begin
  select * into c from public.companies where id = p_company_id for update;
  if not found or c.status <> 'live' then
    return 0;
  end if;
  if p_profit > 0 then
    v_div := round(p_profit * 0.35, 2);
  end if;
  v_retained := p_profit - v_div;

  if v_div > 0 then
    select coalesce(sum(units * (1 + least(1, extract(epoch from (now() - first_bought_at)) / 60 / 45))), 0)
    into v_weight from public.company_holdings where company_id = c.id and units > 0;
    if v_weight > 0 then
      for r in
        select user_id, units, first_bought_at from public.company_holdings where company_id = c.id and units > 0
      loop
        v_share := round(v_div * (r.units * (1 + least(1, extract(epoch from (now() - r.first_bought_at)) / 60 / 45))) / v_weight, 2);
        if v_share > 0 then
          update public.wallets set balance = balance + v_share where user_id = r.user_id;
          update public.company_holdings set dividends_received = dividends_received + v_share
          where company_id = c.id and user_id = r.user_id;
          insert into public.transactions (user_id, type, amount, status, reference, description, metadata)
          values (r.user_id, 'investment_return', v_share, 'completed', public.new_ref('DIV'),
                  'Dividend from ' || c.ticker, jsonb_build_object('kind', 'dividend', 'ticker', c.ticker));
        end if;
      end loop;
    end if;
  end if;

  v_mcap := greatest(c.price * c.total_shares, 1);
  v_new := greatest(round(c.price * (1 + v_retained / v_mcap), 4), round(c.initial_price * 0.05, 4));
  update public.companies
  set treasury = treasury + v_retained, price = v_new, profit_total = profit_total + p_profit,
      dividends_total = dividends_total + v_div, last_tick_at = now()
  where id = c.id;
  insert into public.company_prices (company_id, price, volume) values (c.id, v_new, 0);
  insert into public.company_events (company_id, kind, amount, note)
  values (c.id, case when p_profit >= 0 then 'profit' else 'loss' end, p_profit,
          case when p_profit >= 0
            then 'Earned ' || p_profit || '. ' || v_div || ' paid as dividends, ' || v_retained || ' reinvested.'
            else 'A weak period cost ' || abs(p_profit) || '.' end);
  return v_div;
end;
$$;

revoke execute on function public.apply_company_profit(uuid, numeric) from public, anon, authenticated;
grant execute on function public.apply_company_profit(uuid, numeric) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 10. Contracts are written automatically when a deal goes through
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.trg_contract_investment()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  l public.listings;
  f public.profiles;
  v_delta numeric;
  v_terms jsonb;
begin
  v_delta := case when tg_op = 'INSERT' then new.amount else new.amount - old.amount end;
  if v_delta <= 0 then
    return null;
  end if;
  select * into l from public.listings where id = new.listing_id;
  if not found or l.funding_model = 'fixed_gain' or l.company_id is not null then
    return null;
  end if;
  select * into f from public.profiles where id = l.farmer_id;

  v_terms := jsonb_build_array(
    jsonb_build_object('label', 'Opportunity', 'value', l.title),
    jsonb_build_object('label', 'Funding type', 'value', case l.funding_model::text when 'equity' then 'Equity stake' else 'Project shares' end),
    jsonb_build_object('label', 'Amount invested', 'value', 'NGN ' || to_char(v_delta, 'FM999,999,999,990.00')),
    jsonb_build_object('label', 'Project duration', 'value', l.duration_minutes || ' minutes'),
    jsonb_build_object('label', 'Date', 'value', to_char(now(), 'DD Mon YYYY HH24:MI'))
  );
  if l.funding_model = 'equity' then
    v_terms := v_terms || jsonb_build_array(
      jsonb_build_object('label', 'Stake', 'value', coalesce(new.stake_pct::text, 'proportional') || '% of the project'),
      jsonb_build_object('label', 'Settlement', 'value', 'At maturity the investor receives the amount invested plus the stake percentage, adjusted for the health of the project fund.'));
  else
    v_terms := v_terms || jsonb_build_array(
      jsonb_build_object('label', 'Units and price', 'value', round(new.units, 4) || ' units at NGN ' || coalesce(new.unit_price, l.share_price)),
      jsonb_build_object('label', 'Settlement', 'value', 'At maturity the investor receives their share of the project fund, and dividends as profit is added.'));
  end if;
  v_terms := v_terms || jsonb_build_array(
    jsonb_build_object('label', 'Use of funds', 'value', 'Investors vote on every request the business makes to use project funds.'));

  insert into public.contracts (ref, kind, investor_id, counterparty_id, business_name, representative_name, title, amount, listing_id, source_id, terms)
  values (public.new_ref('INV'), 'investment', new.investor_id, l.farmer_id,
          coalesce(nullif(f.farm_name, ''), l.title), f.full_name, 'Investment agreement', v_delta, l.id, new.id, v_terms);
  return null;
exception when others then
  raise warning 'contract not written: %', sqlerrm;
  return null;
end;
$$;

drop trigger if exists contract_investments on public.investments;
create trigger contract_investments after insert or update of amount on public.investments
  for each row execute function public.trg_contract_investment();

create or replace function public.trg_contract_loan()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  l public.listings;
  f public.profiles;
  v_terms jsonb;
begin
  select * into l from public.listings where id = new.listing_id;
  select * into f from public.profiles where id = new.borrower_id;
  v_terms := jsonb_build_array(
    jsonb_build_object('label', 'Loan for', 'value', l.title),
    jsonb_build_object('label', 'Principal', 'value', 'NGN ' || to_char(new.principal, 'FM999,999,999,990.00')),
    jsonb_build_object('label', 'Interest', 'value', new.rate_pct || '% of the principal over the term'),
    jsonb_build_object('label', 'Total to repay', 'value', 'NGN ' || to_char(new.total_due, 'FM999,999,999,990.00')),
    jsonb_build_object('label', 'Term', 'value', new.term_months || ' month(s), due ' || to_char(new.due_at, 'DD Mon YYYY HH24:MI')),
    jsonb_build_object('label', 'Repayment account', 'value',
      coalesce(new.repay_account_name, 'Lender wallet') || ', ' || coalesce(new.repay_bank_name, 'Clover wallet')
        || coalesce(' ending ' || right(new.repay_account_number, 4), '')),
    jsonb_build_object('label', 'Default', 'value', 'A loan not repaid by the due date is marked overdue and is visible to the lender and to Clover.'),
    jsonb_build_object('label', 'Date', 'value', to_char(now(), 'DD Mon YYYY HH24:MI'))
  );
  insert into public.contracts (ref, kind, investor_id, counterparty_id, business_name, representative_name, title, amount, listing_id, source_id, terms)
  values (public.new_ref('LON'), 'loan', new.lender_id, new.borrower_id,
          coalesce(nullif(f.farm_name, ''), l.title), f.full_name, 'Loan agreement', new.principal, l.id, new.id, v_terms);
  return null;
exception when others then
  raise warning 'contract not written: %', sqlerrm;
  return null;
end;
$$;

drop trigger if exists contract_loans on public.loans;
create trigger contract_loans after insert on public.loans
  for each row execute function public.trg_contract_loan();

create or replace function public.trg_contract_company()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  o public.profiles;
  v_terms jsonb;
begin
  select * into o from public.profiles where id = new.owner_id;
  v_terms := jsonb_build_array(
    jsonb_build_object('label', 'Company', 'value', new.name),
    jsonb_build_object('label', 'Ticker', 'value', new.ticker),
    jsonb_build_object('label', 'Sector', 'value', new.sector),
    jsonb_build_object('label', 'Initial share price', 'value', 'NGN ' || to_char(new.initial_price, 'FM999,999,999,990.00')),
    jsonb_build_object('label', 'Shares issued', 'value', to_char(new.total_shares, 'FM999,999,999,990') || ', all held by the founder at registration'),
    jsonb_build_object('label', 'Market float', 'value', 'When the company goes live, 20% of the shares open for trading.'),
    jsonb_build_object('label', 'Dividends', 'value', 'Part of every profit is paid to shareholders, with longer holders earning more per share. The rest is reinvested into the company.'),
    jsonb_build_object('label', 'Date', 'value', to_char(now(), 'DD Mon YYYY HH24:MI'))
  );
  insert into public.contracts (ref, kind, investor_id, counterparty_id, business_name, representative_name, title, amount, company_id, source_id, terms)
  values (public.new_ref('CMP'), 'company', new.owner_id, null, new.name, o.full_name, 'Company registration agreement',
          round(new.initial_price * new.total_shares, 2), new.id, new.id, v_terms);
  return null;
exception when others then
  raise warning 'contract not written: %', sqlerrm;
  return null;
end;
$$;

drop trigger if exists contract_companies on public.companies;
create trigger contract_companies after insert on public.companies
  for each row execute function public.trg_contract_company();

create or replace function public.trg_contract_shares()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  c public.companies;
  o public.profiles;
  v_terms jsonb;
begin
  if new.side <> 'buy' then
    return null;
  end if;
  select * into c from public.companies where id = new.company_id;
  select * into o from public.profiles where id = c.owner_id;
  v_terms := jsonb_build_array(
    jsonb_build_object('label', 'Company', 'value', c.name || ' (' || c.ticker || ')'),
    jsonb_build_object('label', 'Shares bought', 'value', to_char(new.units, 'FM999,999,999,990')),
    jsonb_build_object('label', 'Price per share', 'value', 'NGN ' || to_char(new.price, 'FM999,999,999,990.00##')),
    jsonb_build_object('label', 'Total paid', 'value', 'NGN ' || to_char(new.amount, 'FM999,999,999,990.00')),
    jsonb_build_object('label', 'Purchase type', 'value', case new.kind when 'primary' then 'Share offering by the company' else 'Market purchase' end),
    jsonb_build_object('label', 'Rights', 'value', 'The holder owns these shares in the company, earns dividends from its profit, and may sell them on the Clover trade page.'),
    jsonb_build_object('label', 'Dividends', 'value', 'Dividends depend on how long shares are held. Retained profit is reinvested, which raises the value of every share.'),
    jsonb_build_object('label', 'Date', 'value', to_char(now(), 'DD Mon YYYY HH24:MI'))
  );
  insert into public.contracts (ref, kind, investor_id, counterparty_id, business_name, representative_name, title, amount, company_id, listing_id, source_id, terms)
  values (public.new_ref('SHR'), 'shares', new.user_id, c.owner_id, c.name, o.full_name, 'Share purchase agreement', new.amount,
          c.id, new.listing_id, new.id, v_terms);
  return null;
exception when others then
  raise warning 'contract not written: %', sqlerrm;
  return null;
end;
$$;

drop trigger if exists contract_shares on public.company_trades;
create trigger contract_shares after insert on public.company_trades
  for each row execute function public.trg_contract_shares();

do $$ begin
  alter publication supabase_realtime add table public.loans;
exception when others then null;
end $$;

-- A loan is only made through an offer, because each lender sets their own rate and repayment account.
create or replace function public.invest(p_listing_id uuid, p_amount numeric)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid;
  v_model public.funding_model;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;
  select funding_model into v_model from public.listings where id = p_listing_id;
  if v_model = 'fixed_gain' then
    raise exception 'Loans are made with an offer, where you set your interest rate and repayment account.';
  end if;
  perform public.apply_investment(p_listing_id, auth.uid(), p_amount, true);
  select i.id into v_id from public.investments i
  where i.listing_id = p_listing_id and i.investor_id = auth.uid();
  return v_id;
end;
$$;

-- Both people are told when a contract is ready to download.
create or replace function public.trg_contract_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (user_id, title, body, href)
  values (new.investor_id, 'Your contract is ready',
          new.title || ' with ' || new.business_name || ' (' || new.ref || '). View it or download the PDF.',
          '/contracts/' || new.id::text);
  if new.counterparty_id is not null and new.counterparty_id <> new.investor_id then
    insert into public.notifications (user_id, title, body, href)
    values (new.counterparty_id, 'A contract was signed',
            new.title || ' (' || new.ref || '). View it or download the PDF.',
            '/contracts/' || new.id::text);
  end if;
  return null;
exception when others then
  return null;
end;
$$;

drop trigger if exists contracts_notify on public.contracts;
create trigger contracts_notify after insert on public.contracts
  for each row execute function public.trg_contract_notify();

-- ==============================================================
-- 20260111000000_lifecycle_settlement
-- ==============================================================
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

-- ==============================================================
-- 20260112000000_company_verification
-- ==============================================================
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

