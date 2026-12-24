-- PRYSM cloud workspace schema. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'My Workspace',
  created_at timestamptz not null default now()
);
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null, area text not null default 'Personal', due_date date, priority text not null default 'Medium' check(priority in ('High','Medium','Low')),
  completed boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null, category text not null default 'Personal', progress int not null default 0 check(progress between 0 and 100),
  created_at timestamptz not null default now()
);
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null, body text not null default '', updated_at timestamptz not null default now()
);
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null, category text not null, amount numeric(12,2) not null check(amount >= 0), spent_on date not null default current_date,
  created_at timestamptz not null default now()
);
create table if not exists public.integration_connections (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null, encrypted_tokens text not null, scopes text[] not null default '{}', updated_at timestamptz not null default now(),
  unique(owner_id, provider)
);
alter table public.workspaces enable row level security;
alter table public.tasks enable row level security;
alter table public.projects enable row level security;
alter table public.notes enable row level security;
alter table public.expenses enable row level security;
alter table public.integration_connections enable row level security;
drop policy if exists "owner workspace access" on public.workspaces;
create policy "owner workspace access" on public.workspaces for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "owner task access" on public.tasks;
create policy "owner task access" on public.tasks for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "owner project access" on public.projects;
create policy "owner project access" on public.projects for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "owner note access" on public.notes;
create policy "owner note access" on public.notes for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "owner expense access" on public.expenses;
create policy "owner expense access" on public.expenses for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "owner integration access" on public.integration_connections;
create policy "owner integration access" on public.integration_connections for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- Single-document workspace sync. RLS ensures users can only access their own payload.
create table if not exists public.workspace_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.workspace_state enable row level security;
drop policy if exists "owner workspace state access" on public.workspace_state;
create policy "owner workspace state access" on public.workspace_state
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Ensure signed-in users can access their own workspace-state row through the Data API.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.workspace_state to authenticated;


-- Dedicated user-owned payment methods (also defined in migrations/20261217_payment_methods.sql).
create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('bank','upi','credit','debit','cash','wallet','netbanking','other')),
  name text not null,
  bank_name text,
  linked_account_id uuid,
  last4 text check (last4 is null or last4 ~ '^[0-9]{4}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payment_methods_owner_active_idx on public.payment_methods(owner_id, active);
alter table public.payment_methods enable row level security;
drop policy if exists "owner payment method access" on public.payment_methods;
create policy "owner payment method access" on public.payment_methods
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
grant select, insert, update, delete on table public.payment_methods to authenticated;
