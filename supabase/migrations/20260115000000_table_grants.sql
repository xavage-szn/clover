-- Table access for every table, including the ones added after the first grants.
-- Supabase does not give new tables to the API roles on its own on this project, so without this
-- the server (service_role) is refused with "permission denied for table ...". The simulation then
-- cannot read its settings, write its log or create companies. Row level security still decides
-- what each signed-in person can see.

grant usage on schema public to anon, authenticated, service_role;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant select on all tables in schema public to anon, authenticated;
grant update on public.platform_settings to authenticated;

-- Tables and sequences created from now on get the same access automatically.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant select on tables to anon, authenticated;
