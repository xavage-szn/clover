-- Makes an existing account the root admin. Run once in the Supabase SQL editor.
-- 1. Create the account normally (sign up on the site).
-- 2. Put its email below and run this. Then open /admin.
update public.profiles
set role = 'admin', kyc_status = 'verified'
where email = 'you@example.com';
