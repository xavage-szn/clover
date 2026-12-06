-- Clover live market simulation, part 1 of 3: new enum values.
-- Run this file on its own. Postgres cannot use a new enum value until the
-- transaction that added it has committed, so the next files must run after it.

alter type public.funding_model add value if not exists 'shares';
alter type public.listing_status add value if not exists 'in_progress';
alter type public.listing_status add value if not exists 'matured';
