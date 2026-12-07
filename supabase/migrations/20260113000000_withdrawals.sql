-- Withdrawals: move money from the available balance out to the user's bank account.
-- Run after 20260112000000_company_verification.sql.

create table if not exists public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  bank_name text not null,
  account_number text not null,
  account_name text not null,
  reference text not null unique,
  status text not null default 'processing' check (status in ('processing', 'paid', 'failed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists withdrawals_user_idx on public.withdrawals (user_id, created_at desc);

alter table public.withdrawals enable row level security;

drop policy if exists "withdrawals_read" on public.withdrawals;

create policy "withdrawals_read" on public.withdrawals for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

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
  update public.wallets set balance = balance - p_amount where user_id = auth.uid();
  insert into public.withdrawals (user_id, amount, bank_name, account_number, account_name, reference)
  values (auth.uid(), p_amount, trim(p_bank), p_account, trim(p_account_name), v_ref)
  returning id into v_id;

  insert into public.transactions (user_id, type, amount, status, reference, description, metadata)
  values (auth.uid(), 'investment', p_amount, 'completed', v_ref,
          'Withdrawal to ' || trim(p_bank) || ' ending ' || right(p_account, 4),
          jsonb_build_object('kind', 'withdrawal', 'withdrawal_id', v_id));

  insert into public.notifications (user_id, title, body, href)
  values (auth.uid(), 'Withdrawal on its way',
          p_amount || ' is being sent to ' || trim(p_bank) || ' ending ' || right(p_account, 4) || '.',
          '/portfolio/withdraw');
  return v_id;
end;
$$;

revoke execute on function public.request_withdrawal(numeric, text, text, text) from public, anon;

grant execute on function public.request_withdrawal(numeric, text, text, text) to authenticated;

-- Marks withdrawals as paid once they have been processing for a few seconds.
create or replace function public.complete_due_withdrawals()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_n integer := 0;
begin
  for r in
    update public.withdrawals set status = 'paid', paid_at = now()
    where status = 'processing' and created_at < now() - interval '15 seconds'
    returning user_id, amount, bank_name, account_number
  loop
    v_n := v_n + 1;
    insert into public.notifications (user_id, title, body, href)
    values (r.user_id, 'Withdrawal sent',
            r.amount || ' was sent to ' || r.bank_name || ' ending ' || right(r.account_number, 4) || '.',
            '/portfolio/withdraw');
  end loop;
  return v_n;
end;
$$;

revoke execute on function public.complete_due_withdrawals() from public, anon, authenticated;

grant execute on function public.complete_due_withdrawals() to service_role;
