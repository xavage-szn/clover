-- Clover messenger and root-admin lock: chat messages in a negotiation, and admin accounts only from Supabase.
-- Run AFTER 6-autopilot.sql. Safe to run more than once.

-- Clover messenger and root-admin lock.
-- 1. Plain chat messages inside a negotiation, so people can talk without changing the terms.
-- 2. Only Supabase (the SQL editor or the service role) can create an admin account.
-- Safe to run more than once.

create or replace function public.send_offer_message(p_offer_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_offer public.offers;
  v_title text;
  v_id uuid;
  v_other uuid;
  v_text text := trim(coalesce(p_body, ''));
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid() and p.suspended_at is not null) then
    raise exception 'This account is suspended. Contact support.';
  end if;
  if length(v_text) < 1 then
    raise exception 'Write a message first';
  end if;
  if length(v_text) > 1000 then
    raise exception 'Messages can be at most 1000 characters';
  end if;

  select * into v_offer from public.offers o where o.id = p_offer_id;
  if not found then
    raise exception 'Conversation not found';
  end if;
  if auth.uid() not in (v_offer.investor_id, v_offer.farmer_id) then
    raise exception 'You are not part of this conversation';
  end if;
  if v_offer.status = 'rejected' then
    raise exception 'This negotiation is closed';
  end if;

  insert into public.offer_messages (offer_id, sender_id, body, offer_snapshot)
  values (p_offer_id, auth.uid(), v_text, '{}'::jsonb)
  returning id into v_id;

  -- Keeps the conversation at the top of both inboxes. The terms and who proposed them do not change.
  update public.offers set latest_message = v_text where id = p_offer_id;

  v_other := case when auth.uid() = v_offer.investor_id then v_offer.farmer_id else v_offer.investor_id end;
  select title into v_title from public.listings where id = v_offer.listing_id;
  insert into public.notifications (user_id, title, body, href)
  values (v_other, 'New message', left(v_text, 120) || ' (' || coalesce(v_title, 'opportunity') || ')', '/messages/' || p_offer_id::text);

  return v_id;
end;
$$;

grant execute on function public.send_offer_message(uuid, text) to authenticated;

-- Profile changes that need the KYC flow are blocked for signed-in users. Work done by Supabase itself
-- (the SQL editor, or the server with the service key) has no signed-in user and is allowed. That is what
-- lets the root admin be set up with a single SQL statement.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() and (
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

-- Admin accounts are created in Supabase only. Nobody can promote themselves or anyone else from the app.
create or replace function public.guard_admin_role()
returns trigger
language plpgsql
as $$
begin
  if new.role = 'admin'
     and (tg_op = 'INSERT' or old.role is distinct from 'admin')
     and auth.uid() is not null then
    raise exception 'Admin accounts can only be set up in Supabase.';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_admin_guard on public.profiles;
create trigger profiles_admin_guard
  before insert or update of role on public.profiles
  for each row execute function public.guard_admin_role();

-- Live updates for conversations.
do $$
declare t text;
begin
  foreach t in array array['offers', 'offer_messages']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when others then null;
    end;
  end loop;
end $$;
