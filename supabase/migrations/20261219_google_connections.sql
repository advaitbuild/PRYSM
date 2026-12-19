-- Google Workspace connection tokens are encrypted by the application before storage.
create table if not exists public.google_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_tokens text not null,
  google_email text,
  granted_scopes text[] not null default '{}',
  connected_services text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.google_connections enable row level security;
drop policy if exists "owner can manage own Google connection" on public.google_connections;
create policy "owner can manage own Google connection" on public.google_connections
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.google_connections to authenticated;
