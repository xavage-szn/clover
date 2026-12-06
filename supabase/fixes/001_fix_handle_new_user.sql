-- Run this once in your Supabase SQL editor to fix signup on an existing database.
-- It replaces handle_new_user so the KYC status is explicitly cast to its enum type.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := new.raw_user_meta_data->>'role';
begin
  if v_role is null or v_role not in ('farmer', 'investor') then
    return new;
  end if;

  insert into public.profiles (
    id, role, full_name, email, phone, date_of_birth, address, city, state,
    id_type, id_number, bank_name, bank_account_number, bank_account_name,
    kyc_status, kyc_submitted_at
  )
  values (
    new.id,
    v_role::public.user_role,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    nullif(new.raw_user_meta_data->>'phone', ''),
    nullif(new.raw_user_meta_data->>'date_of_birth', '')::date,
    nullif(new.raw_user_meta_data->>'address', ''),
    nullif(new.raw_user_meta_data->>'city', ''),
    nullif(new.raw_user_meta_data->>'state', ''),
    nullif(new.raw_user_meta_data->>'id_type', ''),
    nullif(new.raw_user_meta_data->>'id_number', ''),
    nullif(new.raw_user_meta_data->>'bank_name', ''),
    nullif(new.raw_user_meta_data->>'bank_account_number', ''),
    nullif(new.raw_user_meta_data->>'bank_account_name', ''),
    (case when new.raw_user_meta_data->>'id_number' is null then 'not_started' else 'pending' end)::public.kyc_status,
    case when new.raw_user_meta_data->>'id_number' is null then null else now() end
  )
  on conflict (id) do nothing;

  insert into public.wallets (user_id) values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;
