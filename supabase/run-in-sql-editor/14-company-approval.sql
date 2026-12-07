-- Company approval: a new company waits for an admin to approve or reject it.
-- Approving lists it on the market. Rejecting refunds the capital deposit.
-- Run after 20260113000000_withdrawals.sql.

alter table public.companies drop constraint if exists companies_status_check;

alter table public.companies
  add constraint companies_status_check check (status in ('registered', 'queued', 'live', 'suspended', 'rejected'));

alter table public.companies
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists review_note text;

-- Nothing lists itself any more. Admins approve, and the simulation approves its own demo companies.
create or replace function public.release_due_companies()
returns integer
language sql
security definer
set search_path = public
as $$
  select 0;
$$;

-- An admin approves or rejects a company that is waiting in the queue.
create or replace function public.admin_review_company(p_company_id uuid, p_approve boolean, p_note text default null)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  c public.companies;
  r record;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  select * into c from public.companies where id = p_company_id for update;
  if not found then
    raise exception 'Company not found';
  end if;
  if c.status <> 'queued' then
    raise exception 'This company is not waiting for review';
  end if;

  if p_approve then
    perform public.release_company(c.id);
    update public.companies
    set reviewed_at = now(), reviewed_by = auth.uid(), review_note = nullif(trim(coalesce(p_note, '')), '')
    where id = c.id;
    return 'approved';
  end if;

  -- Rejected: the capital deposit goes back to the owner and the shares are cancelled.
  update public.wallets set balance = balance + c.deposit where user_id = c.owner_id;
  insert into public.transactions (user_id, type, amount, status, reference, description, metadata)
  values (c.owner_id, 'refund', c.deposit, 'completed', public.new_ref('RFD'),
          'Capital deposit refunded for ' || c.ticker || ' (registration rejected)',
          jsonb_build_object('kind', 'company_refund', 'company_id', c.id));
  for r in select user_id from public.company_partners where company_id = c.id loop
    insert into public.notifications (user_id, title, body, href)
    values (r.user_id, c.ticker || ' was not approved', c.name || ' was not approved, so your shares were cancelled.', '/trade');
  end loop;
  delete from public.company_holdings where company_id = c.id;
  update public.companies
  set status = 'rejected', treasury = 0, reviewed_at = now(), reviewed_by = auth.uid(),
      review_note = nullif(trim(coalesce(p_note, '')), '')
  where id = c.id;
  insert into public.company_events (company_id, kind, amount, note)
  values (c.id, 'rejected', c.deposit, c.name || ' was not approved. The deposit was refunded.');
  insert into public.notifications (user_id, title, body, href)
  values (c.owner_id, c.ticker || ' was not approved',
          case when nullif(trim(coalesce(p_note, '')), '') is not null then 'Reason: ' || trim(p_note) || '. ' else '' end
            || 'Your capital deposit of ' || c.deposit || ' was refunded to your wallet.',
          '/companies');
  return 'rejected';
end;
$$;

revoke execute on function public.admin_review_company(uuid, boolean, text) from public, anon;

grant execute on function public.admin_review_company(uuid, boolean, text) to authenticated;
