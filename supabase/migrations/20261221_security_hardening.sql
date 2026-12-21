-- PRYSM security hardening (run in Supabase SQL Editor AFTER adding
-- SUPABASE_SERVICE_ROLE_KEY to Vercel env and redeploying).
-- 1) Google token rows: browser session can no longer read/modify them.
--    Only the server (service role) touches encrypted_tokens.
alter table public.google_connections enable row level security;
drop policy if exists "owner can manage own Google connection" on public.google_connections;
revoke all on public.google_connections from anon, authenticated;
grant select, insert, update, delete on public.google_connections to service_role;

-- 2) Ensure RLS is enabled on every user-data table (owner policies are
--    defined in supabase/schema.sql and the feature migrations).
alter table public.workspaces enable row level security;
alter table public.tasks enable row level security;
alter table public.projects enable row level security;
alter table public.notes enable row level security;
alter table public.expenses enable row level security;
alter table public.integration_connections enable row level security;
alter table public.workspace_state enable row level security;
alter table public.payment_methods enable row level security;
alter table public.workspace_backups enable row level security;

-- Verify afterwards (should list rowsecurity = true for every table):
-- select relname, relrowsecurity from pg_class
-- where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname;
