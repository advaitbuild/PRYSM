create table if not exists public.workspace_backups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null,
  payment_methods jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists workspace_backups_user_created_idx
  on public.workspace_backups (user_id, created_at desc);

alter table public.workspace_backups enable row level security;

drop policy if exists "Users can read their own workspace backups" on public.workspace_backups;
create policy "Users can read their own workspace backups"
  on public.workspace_backups for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own workspace backups" on public.workspace_backups;
create policy "Users can create their own workspace backups"
  on public.workspace_backups for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own workspace backups" on public.workspace_backups;
create policy "Users can delete their own workspace backups"
  on public.workspace_backups for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.workspace_backups from anon;
grant select, insert, delete on public.workspace_backups to authenticated;

create or replace function public.prysm_capture_workspace_backup()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved_methods jsonb;
begin
  -- Keep a daily restore point only when the prior workspace is reasonably small.
  if pg_catalog.pg_column_size(old.payload) > 2097152 then
    return new;
  end if;

  if exists (
    select 1
    from public.workspace_backups
    where user_id = old.user_id
      and created_at > pg_catalog.now() - interval '24 hours'
  ) then
    return new;
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', id,
        'kind', kind,
        'name', name,
        'bank_name', bank_name,
        'linked_account_id', linked_account_id,
        'last4', last4,
        'active', active,
        'created_at', created_at,
        'updated_at', updated_at
      ) order by created_at
    ),
    '[]'::jsonb
  )
  into saved_methods
  from public.payment_methods
  where owner_id = old.user_id;

  insert into public.workspace_backups (user_id, payload, payment_methods)
  values (old.user_id, old.payload, coalesce(saved_methods, '[]'::jsonb));

  delete from public.workspace_backups
  where id in (
    select id
    from public.workspace_backups
    where user_id = old.user_id
    order by created_at desc
    offset 30
  );

  return new;
end;
$$;

revoke all on function public.prysm_capture_workspace_backup() from public;
grant execute on function public.prysm_capture_workspace_backup() to authenticated;

drop trigger if exists workspace_state_auto_backup on public.workspace_state;
create trigger workspace_state_auto_backup
  after update of payload on public.workspace_state
  for each row
  when (old.payload is distinct from new.payload)
  execute function public.prysm_capture_workspace_backup();
