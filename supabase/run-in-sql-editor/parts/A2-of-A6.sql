-- Loans, companies, trading and contracts: part 2 of 6
-- Run the parts of this group in order, one at a time. Wait for 'Success' before the next.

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
