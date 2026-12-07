-- Loans, companies, trading and contracts: part 1 of 6
-- Run the parts of this group in order, one at a time. Wait for 'Success' before the next.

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
