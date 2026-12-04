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
    end
    if p_message is null or length(trim(p_message)) < 2 then
      raise exception 'Include a message with your counter-offer';
    end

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
