-- PRYSM: dedicated, user-owned payment methods.
-- Safe to run on an existing workspace. Existing methods are copied from workspace_state.payload.
create extension if not exists pgcrypto;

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

create index if not exists payment_methods_owner_active_idx
  on public.payment_methods(owner_id, active);

alter table public.payment_methods enable row level security;
drop policy if exists "owner payment method access" on public.payment_methods;
create policy "owner payment method access" on public.payment_methods
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

grant select, insert, update, delete on table public.payment_methods to authenticated;

-- Backfill previously saved methods from the user's private workspace payload.
insert into public.payment_methods
  (id, owner_id, kind, name, bank_name, linked_account_id, last4, active)
select
  case when m->>'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       then (m->>'id')::uuid else gen_random_uuid() end,
  ws.user_id,
  case when m->>'kind' in ('bank','upi','credit','debit','cash','wallet','netbanking','other')
       then m->>'kind' else 'other' end,
  coalesce(nullif(m->>'name',''), 'Payment method'),
  nullif(m->>'bankName',''),
  case when m->>'linkedAccountId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       then (m->>'linkedAccountId')::uuid else null end,
  case when m->>'last4' ~ '^[0-9]{4}$' then m->>'last4' else null end,
  coalesce((m->>'active')::boolean, true)
from public.workspace_state ws
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(ws.payload->'paymentMethods') = 'array'
       then ws.payload->'paymentMethods' else '[]'::jsonb end
) as m
on conflict (id) do nothing;

-- Remove the legacy copy only after it has been copied into the dedicated table.
update public.workspace_state
set payload = payload - 'paymentMethods' - 'paymentSetupComplete',
    updated_at = now()
where payload ? 'paymentMethods' or payload ? 'paymentSetupComplete';
