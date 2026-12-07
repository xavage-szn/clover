-- Clover: full database setup for a NEW Supabase project.
-- Paste this whole file into Supabase > SQL Editor > New query, then Run once.

-- ===== 1. Core tables, RLS and money functions =====
-- Clover initial schema
-- Run with: supabase db push  (or paste into the Supabase SQL editor)

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- Enums
-- ─────────────────────────────────────────────────────────────────────────────
create type public.user_role as enum ('farmer', 'investor', 'admin');
create type public.kyc_status as enum ('not_started', 'pending', 'verified', 'rejected');
create type public.listing_status as enum ('draft', 'pending_review', 'active', 'funded', 'closed', 'rejected');
create type public.funding_model as enum ('equity', 'fixed_gain');
create type public.investment_status as enum ('active', 'completed', 'cancelled');
create type public.disbursement_status as enum ('pending', 'approved', 'rejected', 'disbursed', 'failed');
create type public.vote_choice as enum ('approve', 'reject');
create type public.transaction_type as enum ('deposit', 'investment', 'investment_return', 'disbursement', 'refund');
create type public.transaction_status as enum ('pending', 'completed', 'failed');
create type public.dispute_status as enum ('open', 'under_review', 'resolved', 'closed');

-- ─────────────────────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null,
  full_name text not null,
  email text not null,
  phone text,
  date_of_birth date,
  address text,
  city text,
  state text,
  id_type text,
  id_number text,
  bank_name text,
  bank_account_number text,
  bank_account_name text,
  kyc_status public.kyc_status not null default 'not_started',
  kyc_submitted_at timestamptz,
  kyc_reviewed_at timestamptz,
  kyc_rejection_reason text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  balance numeric(14, 2) not null default 0 check (balance >= 0),
  escrow_balance numeric(14, 2) not null default 0 check (escrow_balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null,
  category text not null,
  location text,
  funding_model public.funding_model not null,
  amount_requested numeric(14, 2) not null check (amount_requested > 0),
  amount_raised numeric(14, 2) not null default 0 check (amount_raised >= 0),
  equity_offered numeric(5, 2),
  fixed_gain_rate numeric(5, 2),
  duration_months integer not null check (duration_months > 0),
  target_date date,
  status public.listing_status not null default 'pending_review',
  rejection_reason text,
  image_urls text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.investments (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  investor_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  status public.investment_status not null default 'active',
  created_at timestamptz not null default now(),
  unique (listing_id, investor_id)
);

create table public.disbursement_requests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  farmer_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  purpose text not null,
  bank_name text not null,
  bank_account_number text not null,
  bank_account_name text not null,
  status public.disbursement_status not null default 'pending',
  voting_ends_at timestamptz not null,
  paystack_reference text,
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.disbursement_votes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.disbursement_requests(id) on delete cascade,
  investor_id uuid not null references public.profiles(id) on delete cascade,
  vote public.vote_choice not null,
  created_at timestamptz not null default now(),
  unique (request_id, investor_id)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type public.transaction_type not null,
  amount numeric(14, 2) not null check (amount > 0),
  status public.transaction_status not null default 'pending',
  reference text not null unique,
  paystack_reference text,
  description text,
  listing_id uuid references public.listings(id) on delete set null,
  disbursement_request_id uuid references public.disbursement_requests(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  raised_by uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid references public.listings(id) on delete set null,
  investment_id uuid references public.investments(id) on delete set null,
  disbursement_request_id uuid references public.disbursement_requests(id) on delete set null,
  subject text not null,
  description text not null,
  status public.dispute_status not null default 'open',
  resolution text,
  resolved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  href text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index listings_farmer_idx on public.listings(farmer_id);
create index listings_status_idx on public.listings(status);
create index investments_listing_idx on public.investments(listing_id);
create index investments_investor_idx on public.investments(investor_id);
create index votes_request_idx on public.disbursement_votes(request_id);
create index requests_listing_idx on public.disbursement_requests(listing_id);
create index transactions_user_idx on public.transactions(user_id);
create index transactions_created_idx on public.transactions(created_at desc);
create index disputes_status_idx on public.disputes(status);
create index notifications_user_idx on public.notifications(user_id, read);

-- ─────────────────────────────────────────────────────────────────────────────
-- Helper functions
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;

create or replace function public.has_invested(p_listing_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.investments i
    where i.listing_id = p_listing_id
      and i.investor_id = p_user_id
      and i.status = 'active'
  );
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger wallets_updated_at before update on public.wallets
  for each row execute function public.touch_updated_at();
create trigger listings_updated_at before update on public.listings
  for each row execute function public.touch_updated_at();
create trigger requests_updated_at before update on public.disbursement_requests
  for each row execute function public.touch_updated_at();
create trigger transactions_updated_at before update on public.transactions
  for each row execute function public.touch_updated_at();
create trigger disputes_updated_at before update on public.disputes
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- Signup + onboarding
-- ─────────────────────────────────────────────────────────────────────────────
-- Email signup passes the role and KYC fields as auth metadata. Google signups
-- have no role yet, so the trigger leaves the profile to be created by
-- complete_onboarding() after the user chooses a role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := new.raw_user_meta_data->>'role';
begin
  if v_role is null or v_role not in ('farmer', 'investor') then
    return new;
  end if;

  insert into public.profiles (
    id, role, full_name, email, phone, date_of_birth, address, city, state,
    id_type, id_number, bank_name, bank_account_number, bank_account_name,
    kyc_status, kyc_submitted_at
  )
  values (
    new.id,
    v_role::public.user_role,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    nullif(new.raw_user_meta_data->>'phone', ''),
    nullif(new.raw_user_meta_data->>'date_of_birth', '')::date,
    nullif(new.raw_user_meta_data->>'address', ''),
    nullif(new.raw_user_meta_data->>'city', ''),
    nullif(new.raw_user_meta_data->>'state', ''),
    nullif(new.raw_user_meta_data->>'id_type', ''),
    nullif(new.raw_user_meta_data->>'id_number', ''),
    nullif(new.raw_user_meta_data->>'bank_name', ''),
    nullif(new.raw_user_meta_data->>'bank_account_number', ''),
    nullif(new.raw_user_meta_data->>'bank_account_name', ''),
    (case when new.raw_user_meta_data->>'id_number' is null then 'not_started' else 'pending' end)::public.kyc_status,
    case when new.raw_user_meta_data->>'id_number' is null then null else now() end
  )
  on conflict (id) do nothing;

  insert into public.wallets (user_id) values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.complete_onboarding(
  p_role public.user_role,
  p_full_name text,
  p_phone text,
  p_date_of_birth date,
  p_address text,
  p_city text,
  p_state text,
  p_id_type text,
  p_id_number text,
  p_bank_name text,
  p_bank_account_number text,
  p_bank_account_name text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_role not in ('farmer', 'investor') then
    raise exception 'Invalid account type';
  end if;

  insert into public.profiles (
    id, role, full_name, email, phone, date_of_birth, address, city, state,
    id_type, id_number, bank_name, bank_account_number, bank_account_name,
    kyc_status, kyc_submitted_at
  )
  select
    u.id, p_role, p_full_name, u.email, p_phone, p_date_of_birth, p_address,
    p_city, p_state, p_id_type, p_id_number, p_bank_name, p_bank_account_number,
    p_bank_account_name, 'pending', now()
  from auth.users u
  where u.id = auth.uid()
  on conflict (id) do nothing;

  insert into public.wallets (user_id) values (auth.uid())
  on conflict (user_id) do nothing;
end;
$$;

create or replace function public.update_kyc(
  p_phone text,
  p_date_of_birth date,
  p_address text,
  p_city text,
  p_state text,
  p_id_type text,
  p_id_number text,
  p_bank_name text,
  p_bank_account_number text,
  p_bank_account_name text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set phone = p_phone,
      date_of_birth = p_date_of_birth,
      address = p_address,
      city = p_city,
      state = p_state,
      id_type = p_id_type,
      id_number = p_id_number,
      bank_name = p_bank_name,
      bank_account_number = p_bank_account_number,
      bank_account_name = p_bank_account_name,
      kyc_status = 'pending',
      kyc_submitted_at = now(),
      kyc_rejection_reason = null
  where id = auth.uid()
    and kyc_status in ('not_started', 'rejected');
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Money movement (all security definer so balances cannot be edited directly)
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
begin
  if exists (select 1 from public.transactions t where t.reference = p_reference) then
    return false;
  end if;

  update public.wallets
  set balance = balance + p_amount
  where user_id = p_user_id;

  if not found then
    raise exception 'Wallet not found for user %', p_user_id;
  end if;

  insert into public.transactions (user_id, type, amount, status, reference, description, metadata)
  values (p_user_id, 'deposit', p_amount, 'completed', p_reference, p_description,
          jsonb_build_object('source', 'paystack'));

  return true;
end;
$$;

create or replace function public.invest(p_listing_id uuid, p_amount numeric)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listing public.listings;
  v_wallet public.wallets;
  v_investment_id uuid;
  v_reference text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;

  select * into v_listing from public.listings l where l.id = p_listing_id for update;
  if not found then
    raise exception 'Opportunity not found';
  end if;
  if v_listing.status <> 'active' then
    raise exception 'This opportunity is not open for investment';
  end if;
  if v_listing.farmer_id = auth.uid() then
    raise exception 'You cannot invest in your own opportunity';
  end if;

  select * into v_wallet from public.wallets w where w.user_id = auth.uid() for update;
  if v_wallet.balance < p_amount then
    raise exception 'Insufficient wallet balance. Fund your wallet first.';
  end if;

  update public.wallets
  set balance = balance - p_amount
  where user_id = auth.uid();

  update public.wallets
  set escrow_balance = escrow_balance + p_amount
  where user_id = v_listing.farmer_id;

  insert into public.investments (listing_id, investor_id, amount)
  values (p_listing_id, auth.uid(), p_amount)
  on conflict (listing_id, investor_id)
  do update set amount = public.investments.amount + p_amount
  returning id into v_investment_id;

  update public.listings
  set amount_raised = amount_raised + p_amount,
      status = case
        when amount_raised + p_amount >= amount_requested then 'funded'
        else status
      end
  where id = p_listing_id;

  v_reference := 'INV-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10));

  insert into public.transactions (
    user_id, type, amount, status, reference, description, listing_id, metadata
  )
  values (
    auth.uid(), 'investment', p_amount, 'completed', v_reference,
    'Investment in ' || v_listing.title, p_listing_id,
    jsonb_build_object('farmer_id', v_listing.farmer_id)
  );

  insert into public.notifications (user_id, title, body, href)
  values (
    v_listing.farmer_id, 'New investment',
    'Someone invested ' || p_amount || ' in your opportunity "' || v_listing.title || '".',
    '/listings/' || p_listing_id::text
  );

  return v_investment_id;
end;
$$;

create or replace function public.request_disbursement(
  p_listing_id uuid,
  p_amount numeric,
  p_purpose text,
  p_bank_name text,
  p_bank_account_number text,
  p_bank_account_name text,
  p_voting_hours integer default 72
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listing public.listings;
  v_farmer public.profiles;
  v_available numeric;
  v_request_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_listing from public.listings l where l.id = p_listing_id for update;
  if not found or v_listing.farmer_id <> auth.uid() then
    raise exception 'You do not own this opportunity';
  end if;
  if v_listing.status not in ('funded', 'active') then
    raise exception 'This opportunity cannot be disbursed yet';
  end if;
  if p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;
  if p_purpose is null or length(trim(p_purpose)) < 10 then
    raise exception 'Please describe how the funds will be used';
  end if;

  select coalesce(sum(d.amount), 0) into v_available
  from public.disbursement_requests d
  where d.listing_id = p_listing_id
    and d.status in ('pending', 'approved', 'disbursed');

  if v_listing.amount_raised - v_available < p_amount then
    raise exception 'Amount exceeds the uncommitted funds for this opportunity';
  end if;

  select * into v_farmer from public.profiles p where p.id = auth.uid();

  insert into public.disbursement_requests (
    listing_id, farmer_id, amount, purpose, bank_name, bank_account_number,
    bank_account_name, status, voting_ends_at
  )
  values (
    p_listing_id, auth.uid(), p_amount, p_purpose, p_bank_name,
    p_bank_account_number, p_bank_account_name, 'pending',
    now() + make_interval(hours => p_voting_hours)
  )
  returning id into v_request_id;

  insert into public.notifications (user_id, title, body, href)
  select i.investor_id, 'New disbursement proposal',
         'The farmer has requested ' || p_amount || ' from "' || v_listing.title || '". Vote now.',
         '/disbursements/' || v_request_id::text
  from public.investments i
  where i.listing_id = p_listing_id and i.status = 'active';

  return v_request_id;
end;
$$;

create or replace function public.cast_vote(p_request_id uuid, p_vote public.vote_choice)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.disbursement_requests;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_request from public.disbursement_requests d where d.id = p_request_id for update;
  if not found then
    raise exception 'Proposal not found';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'Voting is closed for this proposal';
  end if;
  if now() > v_request.voting_ends_at then
    raise exception 'The voting period has ended';
  end if;
  if not public.has_invested(v_request.listing_id, auth.uid()) then
    raise exception 'Only investors in this opportunity can vote';
  end if;

  insert into public.disbursement_votes (request_id, investor_id, vote)
  values (p_request_id, auth.uid(), p_vote)
  on conflict (request_id, investor_id) do update set vote = excluded.vote;
end;
$$;

-- Weighted by the amount each investor committed. Approval must represent a
-- majority of the capital raised for the listing.
create or replace function public.finalize_disbursement(p_request_id uuid)
returns public.disbursement_status
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.disbursement_requests;
  v_total numeric;
  v_approve numeric;
  v_result public.disbursement_status;
begin
  select * into v_request from public.disbursement_requests d where d.id = p_request_id for update;
  if not found then
    raise exception 'Proposal not found';
  end if;
  if v_request.status <> 'pending' or now() < v_request.voting_ends_at then
    return v_request.status;
  end if;

  select coalesce(sum(amount), 0) into v_total
  from public.investments
  where listing_id = v_request.listing_id and status = 'active';

  select coalesce(sum(i.amount), 0) into v_approve
  from public.disbursement_votes v
  join public.investments i
    on i.investor_id = v.investor_id and i.listing_id = v_request.listing_id
  where v.request_id = p_request_id and v.vote = 'approve';

  if v_total > 0 and v_approve > v_total / 2 then
    v_result := 'approved';
  else
    v_result := 'rejected';
  end if;

  update public.disbursement_requests
  set status = v_result
  where id = p_request_id and status = 'pending';

  if v_result = 'rejected' then
    update public.wallets
    set escrow_balance = escrow_balance - v_request.amount
    where user_id = v_request.farmer_id;
  end if;

  insert into public.notifications (user_id, title, body, href)
  select i.investor_id,
         case when v_result = 'approved' then 'Proposal approved' else 'Proposal rejected' end,
         'Voting has ended for a disbursement proposal on "' ||
           (select title from public.listings where id = v_request.listing_id) || '".',
         '/disbursements/' || p_request_id::text
  from public.investments i
  where i.listing_id = v_request.listing_id and i.status = 'active';

  return v_result;
end;
$$;

create or replace function public.mark_disbursed(
  p_request_id uuid,
  p_paystack_reference text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.disbursement_requests;
begin
  select * into v_request from public.disbursement_requests d where d.id = p_request_id for update;
  if not found then
    raise exception 'Proposal not found';
  end if;
  if v_request.status <> 'approved' then
    raise exception 'Only approved proposals can be paid out';
  end if;

  update public.disbursement_requests
  set status = 'disbursed', paystack_reference = p_paystack_reference
  where id = p_request_id;

  update public.wallets
  set escrow_balance = escrow_balance - v_request.amount
  where user_id = v_request.farmer_id;

  insert into public.transactions (
    user_id, type, amount, status, reference, paystack_reference, description,
    disbursement_request_id, listing_id, metadata
  )
  values (
    v_request.farmer_id, 'disbursement', v_request.amount, 'completed',
    'DIS-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
    p_paystack_reference, 'Disbursement to bank account', p_request_id,
    v_request.listing_id, jsonb_build_object('bank_name', v_request.bank_name)
  );
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- RLS
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.listings enable row level security;
alter table public.investments enable row level security;
alter table public.disbursement_requests enable row level security;
alter table public.disbursement_votes enable row level security;
alter table public.transactions enable row level security;
alter table public.disputes enable row level security;
alter table public.notifications enable row level security;
alter table public.admin_audit_log enable row level security;

create policy "profiles_read" on public.profiles for select using (
  id = auth.uid()
  or public.is_admin()
  or exists (
    select 1 from public.listings l
    where l.farmer_id = profiles.id and l.status = 'active'
  )
);

create policy "profiles_update_own" on public.profiles for update
  using (id = auth.uid() and not public.is_admin())
  with check (id = auth.uid());

-- Prevent privilege escalation through direct profile updates.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() and (
    new.role <> old.role
    or new.email <> old.email
    or new.kyc_status <> old.kyc_status
    or new.kyc_reviewed_at is distinct from old.kyc_reviewed_at
    or new.bank_account_number is distinct from old.bank_account_number
    or new.id_number is distinct from old.id_number
  ) then
    raise exception 'Use the KYC flow to change protected profile fields';
  end if;
  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

create policy "wallets_read_own" on public.wallets for select
  using (user_id = auth.uid() or public.is_admin());

create policy "listings_read" on public.listings for select using (
  status = 'active' or farmer_id = auth.uid() or public.is_admin()
);

create policy "listings_insert_farmer" on public.listings for insert
  with check (
    farmer_id = auth.uid()
    and status = 'pending_review'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'farmer')
  );

create policy "listings_update_own" on public.listings for update
  using (farmer_id = auth.uid() or public.is_admin())
  with check (farmer_id = auth.uid() or public.is_admin());

create policy "listings_delete_own_draft" on public.listings for delete
  using ((farmer_id = auth.uid() and status = 'draft') or public.is_admin());

create policy "investments_read" on public.investments for select using (
  investor_id = auth.uid()
  or public.is_admin()
  or exists (select 1 from public.listings l where l.id = investments.listing_id and l.farmer_id = auth.uid())
);

create policy "disbursement_read" on public.disbursement_requests for select using (
  farmer_id = auth.uid()
  or public.is_admin()
  or public.has_invested(listing_id, auth.uid())
);

create policy "votes_read" on public.disbursement_votes for select using (
  public.is_admin()
  or investor_id = auth.uid()
  or exists (
    select 1 from public.disbursement_requests d
    where d.id = disbursement_votes.request_id and d.farmer_id = auth.uid()
  )
);

create policy "transactions_read" on public.transactions for select
  using (user_id = auth.uid() or public.is_admin());

create policy "disputes_read" on public.disputes for select using (
  raised_by = auth.uid() or public.is_admin()
);

create policy "disputes_insert_own" on public.disputes for insert
  with check (raised_by = auth.uid());

create policy "notifications_read" on public.notifications for select
  using (user_id = auth.uid());

create policy "notifications_update_own" on public.notifications for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "audit_admin" on public.admin_audit_log for all
  using (public.is_admin()) with check (public.is_admin());

-- ─────────────────────────────────────────────────────────────────────────────
-- KYC document storage (private bucket, users can only access their own folder)
-- ─────────────────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('kyc-documents', 'kyc-documents', false)
on conflict (id) do nothing;

create policy "kyc_insert_own" on storage.objects for insert
  with check (
    bucket_id = 'kyc-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "kyc_select_own" on storage.objects for select
  using (
    bucket_id = 'kyc-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

-- ===== 2. Offers, messages and mediation balances =====
-- Clover offer negotiation + role-specific profile fields

alter table public.profiles
  add column if not exists farm_name text,
  add column if not exists farm_size_hectares numeric(10, 2),
  add column if not exists primary_crop text,
  add column if not exists preferred_sector text,
  add column if not exists investment_budget numeric(14, 2);

alter table public.wallets
  add column if not exists mediation_balance numeric(14, 2) not null default 0 check (mediation_balance >= 0);

do $$ begin
  create type public.offer_status as enum ('pending', 'countered', 'accepted', 'rejected');
exception when duplicate_object then null;
end $$;

create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  investor_id uuid not null references public.profiles(id) on delete cascade,
  farmer_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  equity_offered numeric(5, 2),
  fixed_gain_rate numeric(5, 2),
  duration_months integer not null check (duration_months > 0),
  status public.offer_status not null default 'pending',
  latest_message text,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.offer_messages (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.offers(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  offer_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists offers_listing_idx on public.offers(listing_id);
create index if not exists offers_investor_idx on public.offers(investor_id);
create index if not exists offers_farmer_idx on public.offers(farmer_id);
create index if not exists messages_offer_idx on public.offer_messages(offer_id);

-- An investor can only have one live negotiation per opportunity.
create unique index if not exists offers_one_active_per_investor
  on public.offers(listing_id, investor_id)
  where status in ('pending', 'countered');

create trigger offers_updated_at before update on public.offers
  for each row execute function public.touch_updated_at();

alter table public.offers enable row level security;
alter table public.offer_messages enable row level security;

create policy "offers_participants_read" on public.offers for select using (
  investor_id = auth.uid() or farmer_id = auth.uid() or public.is_admin()
);
create policy "messages_participants_read" on public.offer_messages for select using (
  public.is_admin() or exists (
    select 1 from public.offers o
    where o.id = offer_messages.offer_id
      and (o.investor_id = auth.uid() or o.farmer_id = auth.uid())
  )
);

-- Money movement for offers. All state changes go through these functions.
create or replace function public.create_offer(
  p_listing_id uuid,
  p_amount numeric,
  p_equity_offered numeric,
  p_fixed_gain_rate numeric,
  p_duration_months integer,
  p_message text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listing public.listings;
  v_wallet public.wallets;
  v_offer_id uuid;
  v_snapshot jsonb;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_amount < 1000 then
    raise exception 'Minimum offer is 1000';
  end if;
  if p_message is null or length(trim(p_message)) < 5 then
    raise exception 'Include a short message with your offer';
  end if;

  select * into v_listing from public.listings l where l.id = p_listing_id for update;
  if not found then
    raise exception 'Opportunity not found';
  end if;
  if v_listing.status <> 'active' then
    raise exception 'This opportunity is not open for offers';
  end if;
  if v_listing.farmer_id = auth.uid() then
    raise exception 'You cannot invest in your own opportunity';
  end if;
  if exists (
    select 1 from public.offers o
    where o.listing_id = p_listing_id
      and o.investor_id = auth.uid()
      and o.status in ('pending', 'countered')
  ) then
    raise exception 'You already have an open offer on this opportunity';
  end if;

  select * into v_wallet from public.wallets w where w.user_id = auth.uid() for update;
  if v_wallet.balance < p_amount then
    raise exception 'Insufficient wallet balance. Fund your wallet first.';
  end if;

  update public.wallets
  set balance = balance - p_amount,
      escrow_balance = escrow_balance + p_amount,
      mediation_balance = mediation_balance + p_amount
  where user_id = auth.uid();

  insert into public.offers (
    listing_id, investor_id, farmer_id, amount, equity_offered, fixed_gain_rate,
    duration_months, status, latest_message, updated_by
  )
  values (
    p_listing_id, auth.uid(), v_listing.farmer_id, p_amount,
    coalesce(p_equity_offered, v_listing.equity_offered),
    coalesce(p_fixed_gain_rate, v_listing.fixed_gain_rate),
    coalesce(p_duration_months, v_listing.duration_months),
    'pending', p_message, auth.uid()
  )
  returning id into v_offer_id;

  v_snapshot := jsonb_build_object(
    'amount', p_amount,
    'equity_offered', coalesce(p_equity_offered, v_listing.equity_offered),
    'fixed_gain_rate', coalesce(p_fixed_gain_rate, v_listing.fixed_gain_rate),
    'duration_months', coalesce(p_duration_months, v_listing.duration_months)
  );

  insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
  values (v_offer_id, auth.uid(), p_message, v_snapshot);

  insert into public.notifications (user_id, title, body, href)
  values (
    v_listing.farmer_id, 'New investment offer',
    'An investor sent an offer of ' || p_amount || ' for "' || v_listing.title || '".',
    '/offers/' || v_offer_id::text
  );

  return v_offer_id;
end;
$$;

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
set search_path = public
as $$
declare
  v_offer public.offers;
  v_listing public.listings;
  v_counterparty uuid;
  v_snapshot jsonb;
  v_result public.offer_status;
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

  if p_action = 'accept' then
    update public.offers
    set status = 'accepted', latest_message = coalesce(p_message, latest_message),
        updated_by = auth.uid(), amount = coalesce(p_amount, amount)
    where id = p_offer_id;

    update public.wallets
    set mediation_balance = mediation_balance - v_offer.amount
    where user_id = v_offer.investor_id;

    insert into public.investments (listing_id, investor_id, amount)
    values (v_offer.listing_id, v_offer.investor_id, v_offer.amount)
    on conflict (listing_id, investor_id)
    do update set amount = public.investments.amount + excluded.amount;

    update public.listings
    set amount_raised = amount_raised + v_offer.amount,
        status = case
          when amount_raised + v_offer.amount >= amount_requested then 'funded'
          else status
        end
    where id = v_offer.listing_id;

    insert into public.transactions (
      user_id, type, amount, status, reference, description, listing_id, metadata
    )
    values (
      v_offer.investor_id, 'investment', v_offer.amount, 'completed',
      'INV-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
      'Investment in ' || v_listing.title, v_offer.listing_id,
      jsonb_build_object('offer_id', p_offer_id, 'farmer_id', v_offer.farmer_id)
    );

    if p_message is not null and length(trim(p_message)) > 0 then
      insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
      values (p_offer_id, auth.uid(), p_message,
              jsonb_build_object('amount', v_offer.amount, 'status', 'accepted'));
    end if;

    insert into public.notifications (user_id, title, body, href)
    values (
      v_counterparty, 'Offer accepted',
      'An offer of ' || v_offer.amount || ' on "' || v_listing.title || '" was accepted.',
      '/offers/' || p_offer_id::text
    );

    return 'accepted';
  end if;

  if p_action = 'reject' then
    update public.offers
    set status = 'rejected', latest_message = coalesce(p_message, latest_message),
        updated_by = auth.uid()
    where id = p_offer_id;

    update public.wallets
    set balance = balance + v_offer.amount,
        escrow_balance = escrow_balance - v_offer.amount,
        mediation_balance = mediation_balance - v_offer.amount
    where user_id = v_offer.investor_id;

    if p_message is not null and length(trim(p_message)) > 0 then
      insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
      values (p_offer_id, auth.uid(), p_message, jsonb_build_object('status', 'rejected'));
    end if;

    insert into public.notifications (user_id, title, body, href)
    values (
      v_counterparty, 'Offer rejected',
      'An offer on "' || v_listing.title || '" was rejected and funds were returned.',
      '/offers/' || p_offer_id::text
    );

    return 'rejected';
  end if;

  if p_action = 'counter' then
    if p_amount is null or p_amount < 1000 then
      raise exception 'Counter amount must be at least 1000';
    end if;
    if p_message is null or length(trim(p_message)) < 2 then
      raise exception 'Include a message with your counter-offer';
    end if;

    update public.offers
    set status = 'countered',
        amount = p_amount,
        equity_offered = coalesce(p_equity_offered, equity_offered),
        fixed_gain_rate = coalesce(p_fixed_gain_rate, fixed_gain_rate),
        duration_months = coalesce(p_duration_months, duration_months),
        latest_message = p_message,
        updated_by = auth.uid()
    where id = p_offer_id;

    v_snapshot := jsonb_build_object(
      'amount', p_amount,
      'equity_offered', coalesce(p_equity_offered, v_offer.equity_offered),
      'fixed_gain_rate', coalesce(p_fixed_gain_rate, v_offer.fixed_gain_rate),
      'duration_months', coalesce(p_duration_months, v_offer.duration_months),
      'status', 'countered'
    );

    insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
    values (p_offer_id, auth.uid(), p_message, v_snapshot);

    insert into public.notifications (user_id, title, body, href)
    values (
      v_counterparty, 'Offer adjusted',
      'Terms were adjusted on an offer for "' || v_listing.title || '".',
      '/offers/' || p_offer_id::text
    );

    return 'countered';
  end if;

  raise exception 'Unknown offer action';
end;
$$;

-- ===== 3. Signup trigger fix (safe to run on a fresh project) =====
-- Run this once in your Supabase SQL editor to fix signup on an existing database.
-- It replaces handle_new_user so the KYC status is explicitly cast to its enum type.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := new.raw_user_meta_data->>'role';
begin
  if v_role is null or v_role not in ('farmer', 'investor') then
    return new;
  end if;

  insert into public.profiles (
    id, role, full_name, email, phone, date_of_birth, address, city, state,
    id_type, id_number, bank_name, bank_account_number, bank_account_name,
    kyc_status, kyc_submitted_at
  )
  values (
    new.id,
    v_role::public.user_role,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    nullif(new.raw_user_meta_data->>'phone', ''),
    nullif(new.raw_user_meta_data->>'date_of_birth', '')::date,
    nullif(new.raw_user_meta_data->>'address', ''),
    nullif(new.raw_user_meta_data->>'city', ''),
    nullif(new.raw_user_meta_data->>'state', ''),
    nullif(new.raw_user_meta_data->>'id_type', ''),
    nullif(new.raw_user_meta_data->>'id_number', ''),
    nullif(new.raw_user_meta_data->>'bank_name', ''),
    nullif(new.raw_user_meta_data->>'bank_account_number', ''),
    nullif(new.raw_user_meta_data->>'bank_account_name', ''),
    (case when new.raw_user_meta_data->>'id_number' is null then 'not_started' else 'pending' end)::public.kyc_status,
    case when new.raw_user_meta_data->>'id_number' is null then null else now() end
  )
  on conflict (id) do nothing;

  insert into public.wallets (user_id) values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

-- ===== 4. Grants (new Supabase projects do not grant table access automatically) =====
grant usage on schema public to anon, authenticated, service_role;
grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to authenticated, service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin(), public.has_invested(uuid, uuid) to anon, authenticated, service_role;
grant execute on function
  public.complete_onboarding(public.user_role, text, text, date, text, text, text, text, text, text, text, text),
  public.update_kyc(text, date, text, text, text, text, text, text, text, text),
  public.invest(uuid, numeric),
  public.request_disbursement(uuid, numeric, text, text, text, text, integer),
  public.cast_vote(uuid, public.vote_choice),
  public.finalize_disbursement(uuid),
  public.mark_disbursed(uuid, text),
  public.create_offer(uuid, numeric, numeric, numeric, integer, text),
  public.respond_offer(uuid, text, numeric, numeric, numeric, integer, text)
  to authenticated, service_role;
grant execute on all functions in schema public to service_role;

-- ===== 5. Let the money functions find pgcrypto (Supabase keeps it in the "extensions" schema) =====
alter function public.respond_offer(uuid, text, numeric, numeric, numeric, integer, text) set search_path = public, extensions;
alter function public.invest(uuid, numeric) set search_path = public, extensions;
alter function public.mark_disbursed(uuid, text) set search_path = public, extensions;
-- Negotiation with real amount changes.
-- Either side can accept, adjust (amount and terms) or reject. The investor's reserved money always
-- follows what has been agreed: it is topped up or released when the amount changes.
-- Also lets the money functions find pgcrypto, which Supabase keeps in the "extensions" schema.

alter table public.offers add column if not exists reserved_amount numeric(14, 2);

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
  -- Until the first adjustment, the reserved money equals the original offer amount.
  v_reserved := coalesce(v_offer.reserved_amount, v_offer.amount);
  v_remaining := v_listing.amount_requested - v_listing.amount_raised;

  if p_action = 'accept' then
    if v_offer.updated_by = auth.uid() then
      raise exception 'Wait for the other party to respond to your latest terms';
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

    update public.wallets
    set mediation_balance = mediation_balance - v_offer.amount
    where user_id = v_offer.investor_id;

    insert into public.investments (listing_id, investor_id, amount)
    values (v_offer.listing_id, v_offer.investor_id, v_offer.amount)
    on conflict (listing_id, investor_id)
    do update set amount = public.investments.amount + excluded.amount;

    update public.listings
    set amount_raised = amount_raised + v_offer.amount,
        status = case
          when amount_raised + v_offer.amount >= amount_requested then 'funded'
          else status
        end
    where id = v_offer.listing_id;

    insert into public.transactions (
      user_id, type, amount, status, reference, description, listing_id, metadata
    )
    values (
      v_offer.investor_id, 'investment', v_offer.amount, 'completed',
      'INV-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
      'Investment in ' || v_listing.title, v_offer.listing_id,
      jsonb_build_object('offer_id', p_offer_id, 'farmer_id', v_offer.farmer_id)
    );

    if p_message is not null and length(trim(p_message)) > 0 then
      insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
      values (p_offer_id, auth.uid(), p_message,
              jsonb_build_object('amount', v_offer.amount, 'status', 'accepted'));
    end if;

    insert into public.notifications (user_id, title, body, href)
    values (
      v_counterparty, 'Offer accepted',
      'An offer of ' || v_offer.amount || ' on "' || v_listing.title || '" was accepted.',
      '/offers/' || p_offer_id::text
    );

    return 'accepted';
  end if;

  if p_action = 'reject' then
    update public.offers
    set status = 'rejected', latest_message = coalesce(p_message, latest_message),
        updated_by = auth.uid(), reserved_amount = 0
    where id = p_offer_id;

    update public.wallets
    set balance = balance + v_reserved,
        escrow_balance = escrow_balance - v_reserved,
        mediation_balance = mediation_balance - v_reserved
    where user_id = v_offer.investor_id;

    if p_message is not null and length(trim(p_message)) > 0 then
      insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
      values (p_offer_id, auth.uid(), p_message, jsonb_build_object('status', 'rejected'));
    end if;

    insert into public.notifications (user_id, title, body, href)
    values (
      v_counterparty, 'Offer rejected',
      'An offer on "' || v_listing.title || '" was rejected and funds were returned.',
      '/offers/' || p_offer_id::text
    );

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

    -- Only the investor's own proposals move the investor's money.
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
    values (
      v_counterparty, 'Offer adjusted',
      'Terms were adjusted on an offer for "' || v_listing.title || '".',
      '/offers/' || p_offer_id::text
    );

    return 'countered';
  end if;

  raise exception 'Unknown offer action';
end;
$$;

alter function public.invest(uuid, numeric) set search_path = public, extensions;
alter function public.mark_disbursed(uuid, text) set search_path = public, extensions;

-- Table access for every table, including the ones added after the first grants.
-- Supabase does not give new tables to the API roles on its own on this project, so without this
-- the server (service_role) is refused with "permission denied for table ...". The simulation then
-- cannot read its settings, write its log or create companies. Row level security still decides
-- what each signed-in person can see.

grant usage on schema public to anon, authenticated, service_role;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant select on all tables in schema public to anon, authenticated;
grant update on public.platform_settings to authenticated;

-- Tables and sequences created from now on get the same access automatically.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant select on tables to anon, authenticated;
