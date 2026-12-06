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
