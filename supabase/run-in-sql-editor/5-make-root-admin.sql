-- Makes an existing account the root admin. Run once in the Supabase SQL editor,
-- AFTER 7-messenger-root-admin.sql (or run-all-after-enums.sql).
-- 1. Create the account normally (sign up on the site).
-- 2. Put its email below and run this.
-- 3. Open yoursite.com/admin and sign in with that account. Nobody else can sign in there.
update public.profiles
set role = 'admin', kyc_status = 'verified'
where email = 'you@example.com';
