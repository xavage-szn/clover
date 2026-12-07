-- Loans, companies, trading and contracts: part 6 of 6
-- Run the parts of this group in order, one at a time. Wait for 'Success' before the next.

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
