-- Optional: confirms the simulation setup worked. Every row should say ok.
select 'enum funding_model has shares' as check,
       case when exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'funding_model' and e.enumlabel = 'shares') then 'ok' else 'MISSING' end as result
union all
select 'enum listing_status has in_progress / matured',
       case when (select count(*) from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'listing_status' and e.enumlabel in ('in_progress', 'matured')) = 2 then 'ok' else 'MISSING' end
union all
select 'table ' || t, case when to_regclass('public.' || t) is not null then 'ok' else 'MISSING' end
from unnest(array['pool_events', 'sim_state', 'sim_log']) as t
union all
select 'function ' || f, case when to_regproc('public.' || f) is not null then 'ok' else 'MISSING' end
from unnest(array['apply_investment', 'apply_profit', 'inject_profit', 'settle_listing', 'expire_unfilled_listing', 'sim_cast_vote', 'sim_acquire_tick', 'finalize_disbursement']) as f
union all
select 'simulation switch row', case when exists (select 1 from public.sim_state where id = 1) then 'ok' else 'MISSING' end;

-- Admin platform checks (run after 4-admin-platform.sql)
select 'admin: ' || t as check, case when to_regclass('public.' || t) is not null then 'ok' else 'MISSING' end as result
from unnest(array['reviews', 'platform_events', 'platform_settings']) as t
union all
select 'admin fn: ' || f, case when to_regproc('public.' || f) is not null then 'ok' else 'MISSING' end
from unnest(array['submit_review', 'admin_set_suspended', 'admin_close_listing', 'guard_suspended']) as f
union all
select 'profiles.suspended_at', case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'suspended_at') then 'ok' else 'MISSING' end;

-- Autopilot checks (run after 6-autopilot.sql)
select 'settings.max_investor_share_pct' as check,
       case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'platform_settings' and column_name = 'max_investor_share_pct') then 'ok' else 'MISSING' end as result
union all
select 'function sim_housekeeping', case when to_regproc('public.sim_housekeeping') is not null then 'ok' else 'MISSING' end
union all
select 'trigger offers_cap', case when exists (select 1 from pg_trigger where tgname = 'offers_cap') then 'ok' else 'MISSING' end
union all
select 'raises with made-up progress (should be 0)',
       (select count(*)::text from public.listings l
        where l.status = 'active' and l.amount_raised <> coalesce((select sum(i.amount) from public.investments i where i.listing_id = l.id and i.status <> 'cancelled'), 0));

-- Messenger and root admin checks (run after 7-messenger-root-admin.sql)
select 'function send_offer_message' as check, case when to_regproc('public.send_offer_message') is not null then 'ok' else 'MISSING' end as result
union all
select 'trigger profiles_admin_guard', case when exists (select 1 from pg_trigger where tgname = 'profiles_admin_guard') then 'ok' else 'MISSING' end;

-- Stake ledger checks (run after 8-stake-ledger.sql)
select 'column listings.stake_sold' as check, case when exists (select 1 from information_schema.columns where table_name = 'listings' and column_name = 'stake_sold') then 'ok' else 'MISSING' end as result
union all
select 'column investments.stake_pct', case when exists (select 1 from information_schema.columns where table_name = 'investments' and column_name = 'stake_pct') then 'ok' else 'MISSING' end
union all
select 'funding window is 10 minutes', case when (select max_funding_minutes from public.platform_settings where id = 1) = 10 then 'ok' else 'CHECK platform_settings' end
union all
select 'demo listings left', (select count(*)::text from public.listings l join public.profiles p on p.id = l.farmer_id where p.email ~* '^(invest|explore)-farmer-[0-9]+@demo\.clover\.app$');

-- Unread message counters (run after 9-message-reads.sql)
select 'function unread_message_count' as check, case when to_regproc('public.unread_message_count') is not null then 'ok' else 'MISSING' end as result
union all
select 'function mark_conversation_read', case when to_regproc('public.mark_conversation_read') is not null then 'ok' else 'MISSING' end;
