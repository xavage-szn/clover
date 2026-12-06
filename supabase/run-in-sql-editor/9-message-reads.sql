-- Clover unread message counters: the messenger badge and per-conversation unread. Run AFTER 8-stake-ledger.sql. Safe to run more than once.

-- Unread message counters for the messenger icon and the inbox.
-- A conversation is "read" up to the last time its owner opened it. Safe to run more than once.

create table if not exists public.message_reads (
  user_id uuid not null references public.profiles(id) on delete cascade,
  offer_id uuid not null references public.offers(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (user_id, offer_id)
);

alter table public.message_reads enable row level security;
drop policy if exists "message_reads_own" on public.message_reads;
create policy "message_reads_own" on public.message_reads for select using (user_id = auth.uid());

create or replace function public.mark_conversation_read(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  if not exists (
    select 1 from public.offers o
    where o.id = p_offer_id and auth.uid() in (o.investor_id, o.farmer_id)
  ) then
    return;
  end if;
  insert into public.message_reads (user_id, offer_id, last_read_at)
  values (auth.uid(), p_offer_id, now())
  on conflict (user_id, offer_id) do update set last_read_at = now();
end;
$$;

-- Messages sent by the other person since this user last opened the conversation.
create or replace function public.unread_by_conversation()
returns table (offer_id uuid, unread integer)
language sql
stable
security definer
set search_path = public
as $$
  select m.offer_id, count(*)::integer as unread
  from public.offer_messages m
  join public.offers o on o.id = m.offer_id
  left join public.message_reads r on r.offer_id = m.offer_id and r.user_id = auth.uid()
  where auth.uid() in (o.investor_id, o.farmer_id)
    and m.sender_id <> auth.uid()
    and (r.last_read_at is null or m.created_at > r.last_read_at)
  group by m.offer_id;
$$;

create or replace function public.unread_message_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(unread), 0)::integer from public.unread_by_conversation();
$$;

revoke execute on function public.mark_conversation_read(uuid) from public, anon;
revoke execute on function public.unread_by_conversation() from public, anon;
revoke execute on function public.unread_message_count() from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.unread_by_conversation() to authenticated;
grant execute on function public.unread_message_count() to authenticated;
