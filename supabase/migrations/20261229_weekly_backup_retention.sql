-- Weekly backup retention: daily restore points for 7 days, then one
-- weekly copy for up to 12 weeks. Run once in Supabase SQL Editor.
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

  -- Retention: daily points for 7 days, then one weekly copy
  -- (latest that week) for up to 12 weeks; cap 40 rows.
  delete from public.workspace_backups
  where id in (
    select id from (
      select id, created_at,
        row_number() over (order by created_at desc) as rn,
        row_number() over (
          partition by date_trunc('week', created_at)
          order by created_at desc
        ) as week_rn
      from public.workspace_backups
      where user_id = old.user_id
    ) ranked
    where rn > 40
       or (created_at < now() - interval '7 days'
           and (week_rn > 1 or created_at < now() - interval '84 days'))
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
