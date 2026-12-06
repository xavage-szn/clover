-- Clover admin platform: suspension, reviews, project limits and the live event stream.
-- Run AFTER 2-simulation.sql. Safe to run more than once.

-- Clover admin platform: suspension, reviews, platform settings and the event stream.
-- Safe to run more than once.

-- ─────────────────────────────────────────────────────────────────────────────
-- Suspension
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.profiles
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_reason text;

create or replace function public.guard_suspended()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := nullif(to_jsonb(new) ->> tg_argv[0], '')::uuid;
begin
  if v_uid is not null and exists (
    select 1 from public.profiles p where p.id = v_uid and p.suspended_at is not null
  ) then
    raise exception 'This account is suspended. Contact support.';
  end if;
  return new;
end;
$$;

drop trigger if exists investments_suspended on public.investments;
create trigger investments_suspended before insert on public.investments
  for each row execute function public.guard_suspended('investor_id');
drop trigger if exists offers_suspended on public.offers;
create trigger offers_suspended before insert on public.offers
  for each row execute function public.guard_suspended('investor_id');
drop trigger if exists votes_suspended on public.disbursement_votes;
create trigger votes_suspended before insert on public.disbursement_votes
  for each row execute function public.guard_suspended('investor_id');
drop trigger if exists listings_suspended on public.listings;
create trigger listings_suspended before insert on public.listings
  for each row execute function public.guard_suspended('farmer_id');
drop trigger if exists requests_suspended on public.disbursement_requests;
create trigger requests_suspended before insert on public.disbursement_requests
  for each row execute function public.guard_suspended('farmer_id');

create or replace function public.admin_set_suspended(p_user_id uuid, p_suspended boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
begin
  if not public.is_admin() then
    raise exception 'Only admins can suspend accounts';
  end if;
  select role into v_role from public.profiles where id = p_user_id;
  if not found then
    raise exception 'User not found';
  end if;
  if v_role = 'admin' then
    raise exception 'Admin accounts cannot be suspended';
  end if;

  update public.profiles
  set suspended_at = case when p_suspended then now() else null end,
      suspended_reason = case when p_suspended then nullif(trim(coalesce(p_reason, '')), '') else null end
  where id = p_user_id;

  insert into public.notifications (user_id, title, body, href)
  values (
    p_user_id,
    case when p_suspended then 'Account suspended' else 'Account restored' end,
    case when p_suspended
      then 'Your account was suspended. ' || coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Contact support for details.')
      else 'Your account was restored. You can use Clover again.'
    end,
    '/dashboard'
  );
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Platform settings (one row)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  min_runtime_minutes integer not null default 5 check (min_runtime_minutes >= 1),
  max_runtime_minutes integer not null default 1440,
  min_funding_minutes integer not null default 10 check (min_funding_minutes >= 1),
  max_funding_minutes integer not null default 120,
  updated_at timestamptz not null default now(),
  check (max_runtime_minutes >= min_runtime_minutes),
  check (max_funding_minutes >= min_funding_minutes)
);
insert into public.platform_settings (id) values (1) on conflict (id) do nothing;

alter table public.platform_settings enable row level security;
drop policy if exists "settings_read" on public.platform_settings;
create policy "settings_read" on public.platform_settings for select to authenticated using (true);
drop policy if exists "settings_admin_write" on public.platform_settings;
create policy "settings_admin_write" on public.platform_settings for update using (public.is_admin()) with check (public.is_admin());

-- Every new project must respect the duration limits. The raise window defaults to the maximum.
create or replace function public.enforce_listing_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.platform_settings;
begin
  select * into s from public.platform_settings where id = 1;
  if found and (new.duration_minutes < s.min_runtime_minutes or new.duration_minutes > s.max_runtime_minutes) then
    raise exception 'Project duration must be between % and % minutes', s.min_runtime_minutes, s.max_runtime_minutes;
  end if;
  return new;
end;
$$;

drop trigger if exists listings_limits on public.listings;
create trigger listings_limits before insert on public.listings
  for each row execute function public.enforce_listing_limits();

create or replace function public.listings_set_windows()
returns trigger
language plpgsql
as $$
declare
  v_minutes integer;
begin
  if new.status = 'active' and new.funding_ends_at is null then
    select max_funding_minutes into v_minutes from public.platform_settings where id = 1;
    new.funding_ends_at := now() + make_interval(mins => coalesce(v_minutes, 60));
  end if;
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Reviews
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewer_role public.user_role not null,
  phase text not null check (phase in ('during', 'after')),
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, reviewer_id, phase)
);
create index if not exists reviews_listing_idx on public.reviews(listing_id, created_at desc);

alter table public.reviews enable row level security;
drop policy if exists "reviews_read" on public.reviews;
create policy "reviews_read" on public.reviews for select to authenticated using (true);

drop trigger if exists reviews_suspended on public.reviews;
create trigger reviews_suspended before insert on public.reviews
  for each row execute function public.guard_suspended('reviewer_id');

-- Investors review while they are invested ("during") and after the project matures ("after").
-- The farmer can rate their own project's run in the same two phases.
create or replace function public.submit_review(p_listing_id uuid, p_rating integer, p_comment text default null)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
  v_role public.user_role;
  v_phase text;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Choose a rating from 1 to 5';
  end if;
  if p_comment is not null and length(p_comment) > 1000 then
    raise exception 'Keep the comment under 1000 characters';
  end if;

  select * into v_l from public.listings l where l.id = p_listing_id;
  if not found then
    raise exception 'Project not found';
  end if;

  if v_l.farmer_id = auth.uid() then
    v_role := 'farmer';
  elsif exists (
    select 1 from public.investments i
    where i.listing_id = p_listing_id and i.investor_id = auth.uid() and i.status <> 'cancelled'
  ) then
    v_role := 'investor';
  else
    raise exception 'Only investors in this project and its farmer can review it';
  end if;

  if v_l.status = 'matured' then
    v_phase := 'after';
  elsif v_l.status in ('active', 'in_progress', 'funded') then
    v_phase := 'during';
  else
    raise exception 'This project cannot be reviewed right now';
  end if;

  insert into public.reviews (listing_id, reviewer_id, reviewer_role, phase, rating, comment)
  values (p_listing_id, auth.uid(), v_role, v_phase, p_rating, nullif(trim(coalesce(p_comment, '')), ''))
  on conflict (listing_id, reviewer_id, phase) do update
    set rating = excluded.rating, comment = excluded.comment, updated_at = now()
  returning id into v_id;

  return v_id;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Admin project controls
-- ─────────────────────────────────────────────────────────────────────────────
-- Ends a project early: a raise in progress is refunded, a running project is settled now.
create or replace function public.admin_close_listing(p_listing_id uuid, p_reason text default null)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_l public.listings;
begin
  if not public.is_admin() then
    raise exception 'Only admins can close projects';
  end if;
  select * into v_l from public.listings l where l.id = p_listing_id for update;
  if not found then
    raise exception 'Project not found';
  end if;

  if v_l.status = 'active' then
    update public.listings set funding_ends_at = now() - interval '1 second' where id = p_listing_id;
    perform public.expire_unfilled_listing(p_listing_id);
  elsif v_l.status = 'in_progress' then
    update public.listings set matures_at = now() - interval '1 second' where id = p_listing_id;
    perform public.settle_listing(p_listing_id);
  elsif v_l.status in ('pending_review', 'draft') then
    update public.listings set status = 'closed' where id = p_listing_id;
  else
    raise exception 'This project is already %', v_l.status;
  end if;

  if nullif(trim(coalesce(p_reason, '')), '') is not null then
    update public.listings set rejection_reason = trim(p_reason) where id = p_listing_id;
  end if;
  return (select status::text from public.listings where id = p_listing_id);
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Event stream. Triggers record what happens; the admin feed shows it live.
-- Logging never blocks the action that caused it.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.platform_events (
  id bigserial primary key,
  kind text not null,
  actor_id uuid,
  target_type text,
  target_id text,
  summary text not null,
  meta jsonb not null default '{}'::jsonb,
  is_bot boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists platform_events_created_idx on public.platform_events(created_at desc);
create index if not exists platform_events_kind_idx on public.platform_events(kind, created_at desc);

alter table public.platform_events enable row level security;
drop policy if exists "events_admin_read" on public.platform_events;
create policy "events_admin_read" on public.platform_events for select using (public.is_admin());

create or replace function public.ev(
  p_kind text, p_actor uuid, p_type text, p_target text, p_summary text, p_meta jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.platform_events (kind, actor_id, target_type, target_id, summary, meta, is_bot)
  values (
    p_kind, p_actor, p_type, p_target, p_summary, coalesce(p_meta, '{}'::jsonb),
    coalesce((select lower(email) like '%@demo.clover.app' from public.profiles where id = p_actor), false)
  );
exception when others then
  null;
end;
$$;

create or replace function public.person_name(p_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select full_name from public.profiles where id = p_id), 'Someone');
$$;

create or replace function public.trg_ev_profiles()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.ev('user.signup', new.id, 'user', new.id::text,
      new.full_name || ' joined as ' || new.role::text, jsonb_build_object('role', new.role));
  else
    if new.suspended_at is distinct from old.suspended_at then
      perform public.ev(case when new.suspended_at is null then 'user.reinstated' else 'user.suspended' end,
        new.id, 'user', new.id::text,
        new.full_name || case when new.suspended_at is null then ' was reinstated' else ' was suspended' end,
        jsonb_build_object('reason', new.suspended_reason));
    end if;
    if new.kyc_status is distinct from old.kyc_status then
      perform public.ev('user.kyc', new.id, 'user', new.id::text,
        new.full_name || ' KYC is now ' || new.kyc_status::text, jsonb_build_object('status', new.kyc_status));
    end if;
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_listings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.ev('listing.created', new.farmer_id, 'listing', new.id::text,
      '"' || new.title || '" was listed (' || new.funding_model::text || ', ' || new.amount_requested || ')',
      jsonb_build_object('model', new.funding_model, 'amount', new.amount_requested));
  elsif new.status is distinct from old.status then
    perform public.ev('listing.' || new.status::text, new.farmer_id, 'listing', new.id::text,
      '"' || new.title || '" moved from ' || old.status::text || ' to ' || new.status::text,
      jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_investments()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ev('investment.created', new.investor_id, 'listing', new.listing_id::text,
    public.person_name(new.investor_id) || ' invested ' || new.amount || ' in "' ||
      coalesce((select title from public.listings where id = new.listing_id), 'a project') || '"',
    jsonb_build_object('amount', new.amount, 'units', new.units));
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_requests()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.ev('funds.requested', new.farmer_id, 'request', new.id::text,
      public.person_name(new.farmer_id) || ' asked investors for ' || new.amount,
      jsonb_build_object('amount', new.amount, 'listing_id', new.listing_id));
  elsif new.status is distinct from old.status then
    perform public.ev('funds.' || new.status::text, new.farmer_id, 'request', new.id::text,
      'A funding request for ' || new.amount || ' was ' ||
        case when new.status::text = 'disbursed' then 'approved and paid out' else new.status::text end,
      jsonb_build_object('amount', new.amount, 'listing_id', new.listing_id));
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_votes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ev('vote.cast', new.investor_id, 'request', new.request_id::text,
    public.person_name(new.investor_id) || ' voted to ' || new.vote::text,
    jsonb_build_object('vote', new.vote));
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_disputes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.ev('dispute.opened', new.raised_by, 'dispute', new.id::text,
      public.person_name(new.raised_by) || ' opened a dispute: ' || new.subject, '{}'::jsonb);
  elsif new.status is distinct from old.status then
    perform public.ev('dispute.' || new.status::text, new.raised_by, 'dispute', new.id::text,
      'Dispute "' || new.subject || '" is now ' || new.status::text, '{}'::jsonb);
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_reviews()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ev('review.created', new.reviewer_id, 'listing', new.listing_id::text,
    public.person_name(new.reviewer_id) || ' rated "' ||
      coalesce((select title from public.listings where id = new.listing_id), 'a project') || '" ' || new.rating || '/5',
    jsonb_build_object('rating', new.rating, 'phase', new.phase));
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_offers()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.ev('offer.created', new.investor_id, 'offer', new.id::text,
      public.person_name(new.investor_id) || ' offered ' || new.amount || ' on "' ||
        coalesce((select title from public.listings where id = new.listing_id), 'a project') || '"',
      jsonb_build_object('amount', new.amount));
  elsif new.status is distinct from old.status then
    perform public.ev('offer.' || new.status::text, new.investor_id, 'offer', new.id::text,
      'An offer of ' || new.amount || ' was ' || new.status::text, jsonb_build_object('amount', new.amount));
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_pool()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind <> 'raise' then
    perform public.ev('pool.' || new.kind, null, 'listing', new.listing_id::text,
      coalesce((select title from public.listings where id = new.listing_id), 'A project') || ': ' ||
        coalesce(new.note, new.kind) || ' (' || new.amount || ')',
      jsonb_build_object('amount', new.amount, 'pool_value', new.pool_value_after));
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ev('admin.' || new.action, new.admin_id, new.target_type, new.target_id,
    public.person_name(new.admin_id) || ' ran ' || replace(new.action, '_', ' '), coalesce(new.details, '{}'::jsonb));
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.trg_ev_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ev('admin.settings', null, 'settings', '1',
    'Project limits set to ' || new.min_runtime_minutes || '-' || new.max_runtime_minutes || ' min runtime, ' ||
      new.min_funding_minutes || '-' || new.max_funding_minutes || ' min raise window', '{}'::jsonb);
  return null;
exception when others then
  return null;
end;
$$;

drop trigger if exists ev_profiles on public.profiles;
create trigger ev_profiles after insert or update on public.profiles for each row execute function public.trg_ev_profiles();
drop trigger if exists ev_listings on public.listings;
create trigger ev_listings after insert or update on public.listings for each row execute function public.trg_ev_listings();
drop trigger if exists ev_investments on public.investments;
create trigger ev_investments after insert on public.investments for each row execute function public.trg_ev_investments();
drop trigger if exists ev_requests on public.disbursement_requests;
create trigger ev_requests after insert or update on public.disbursement_requests for each row execute function public.trg_ev_requests();
drop trigger if exists ev_votes on public.disbursement_votes;
create trigger ev_votes after insert on public.disbursement_votes for each row execute function public.trg_ev_votes();
drop trigger if exists ev_disputes on public.disputes;
create trigger ev_disputes after insert or update on public.disputes for each row execute function public.trg_ev_disputes();
drop trigger if exists ev_reviews on public.reviews;
create trigger ev_reviews after insert on public.reviews for each row execute function public.trg_ev_reviews();
drop trigger if exists ev_offers on public.offers;
create trigger ev_offers after insert or update on public.offers for each row execute function public.trg_ev_offers();
drop trigger if exists ev_pool on public.pool_events;
create trigger ev_pool after insert on public.pool_events for each row execute function public.trg_ev_pool();
drop trigger if exists ev_audit on public.admin_audit_log;
create trigger ev_audit after insert on public.admin_audit_log for each row execute function public.trg_ev_audit();
drop trigger if exists ev_settings on public.platform_settings;
create trigger ev_settings after update on public.platform_settings for each row execute function public.trg_ev_settings();

-- Live updates for the admin feed.
do $$
declare t text;
begin
  foreach t in array array['platform_events', 'reviews', 'profiles']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then null;
    end;
  end loop;
end $$;

-- Only the app (service role) and signed-in admins call these.
revoke execute on function public.ev(text, uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.ev(text, uuid, text, text, text, jsonb) to service_role;
revoke execute on function public.admin_set_suspended(uuid, boolean, text) from public, anon;
revoke execute on function public.admin_close_listing(uuid, text) from public, anon;
grant execute on function public.admin_set_suspended(uuid, boolean, text) to authenticated, service_role;
grant execute on function public.admin_close_listing(uuid, text) to authenticated, service_role;
grant execute on function public.submit_review(uuid, integer, text) to authenticated, service_role;
