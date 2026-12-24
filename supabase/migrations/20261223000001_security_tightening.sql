-- PRYSM server-end security tightening. Run once in Supabase SQL Editor.
-- Safe to re-run. Companion code deploy expects chat_contacts to exist,
-- so run this right after that deploy goes live.
--
-- What this closes:
--  1. Chat partners could read each other's email/phone columns through
--     the Data API (profile select policy). Contact details move to a
--     private own-only table; profiles keep no email/phone at all.
--  2. Email spoofing: the stored email is forced from the auth account.
--  3. Discovery enumeration: find_chat_user is rate limited.
--  4. Starting chats / adding group members by raw user id bypassed the
--     findable opt-in. Now findable (or already sharing a chat) required.
--  5. Members could promote their own role; column grants stop that.
--  6. Reply/attachment references could point outside the conversation.
--  7. Deleted chat files stayed in storage (no delete policy existed).
--  8. Legacy integration_connections tokens were readable by the owner
--     browser session; now service-role only, like google_connections.
--  9. anon loses every grant on public tables; RLS is forced everywhere.

-- ---------------------------------------------------------------- contacts
create table if not exists public.chat_contacts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_lower text,
  phone_e164 text,
  updated_at timestamptz not null default now()
);
create unique index if not exists chat_contacts_email_idx
  on public.chat_contacts(email_lower) where email_lower is not null;
create unique index if not exists chat_contacts_phone_idx
  on public.chat_contacts(phone_e164) where phone_e164 is not null;
alter table public.chat_contacts enable row level security;
alter table public.chat_contacts force row level security;
drop policy if exists "own chat contact" on public.chat_contacts;
create policy "own chat contact" on public.chat_contacts
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.chat_contacts from anon, public;
grant select, insert, update, delete on public.chat_contacts to authenticated;

-- Move existing contact details, then drop them from profiles.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'chat_profiles'
               and column_name = 'email_lower') then
    insert into public.chat_contacts(user_id, email_lower, phone_e164)
    select user_id, email_lower, phone_e164 from public.chat_profiles
    on conflict (user_id) do nothing;
    alter table public.chat_profiles drop column email_lower;
    alter table public.chat_profiles drop column phone_e164;
  end if;
end $$;

-- Stored email always comes from the auth account, never from the client.
create or replace function public.chat_contacts_force_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select lower(email) into new.email_lower from auth.users where id = new.user_id;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists chat_contacts_force_email on public.chat_contacts;
create trigger chat_contacts_force_email
  before insert or update on public.chat_contacts
  for each row execute function public.chat_contacts_force_email();
-- Backfill/correct every existing row from auth.
update public.chat_contacts c
   set email_lower = lower(u.email)
  from auth.users u where u.id = c.user_id;

-- ------------------------------------------------------------- discovery
create table if not exists public.chat_lookup_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists chat_lookup_log_idx on public.chat_lookup_log(user_id, at desc);
alter table public.chat_lookup_log enable row level security;
alter table public.chat_lookup_log force row level security;
revoke all on public.chat_lookup_log from anon, authenticated, public;

create or replace function public.find_chat_user(query text)
returns table (user_id uuid, display_name text)
language plpgsql security definer set search_path = public as $$
declare q text := lower(trim(query)); digits text; recent int;
begin
  if auth.uid() is null or q = '' or length(q) > 254 then return; end if;
  digits := regexp_replace(q, '[^0-9]', '', 'g');
  -- Exact email, or a full phone number. Nothing fuzzier, ever.
  if position('@' in q) = 0 and length(digits) < 10 then return; end if;
  select count(*) into recent from public.chat_lookup_log
   where user_id = auth.uid() and at > now() - interval '1 hour';
  if recent >= 20 then raise exception 'rate limited'; end if;
  insert into public.chat_lookup_log(user_id) values (auth.uid());
  delete from public.chat_lookup_log
   where user_id = auth.uid() and at < now() - interval '1 day';
  return query
    select p.user_id, p.display_name
      from public.chat_profiles p
      join public.chat_contacts c on c.user_id = p.user_id
     where p.findable and p.user_id <> auth.uid()
       and not public.is_blocked_pair(auth.uid(), p.user_id)
       and (c.email_lower = q
         or (length(digits) >= 10 and c.phone_e164 is not null
             and right(regexp_replace(c.phone_e164, '[^0-9]', '', 'g'), 10)
               = right(digits, 10)))
     limit 1;
end $$;

-- ------------------------------------------- chat creation respects opt-in
create or replace function public.start_direct_chat(target uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  if auth.uid() is null or target = auth.uid() then raise exception 'invalid target'; end if;
  if public.is_blocked_pair(auth.uid(), target) then raise exception 'blocked'; end if;
  if not exists (select 1 from public.chat_profiles where user_id = target) then
    raise exception 'not found';
  end if;
  select c.id into conv from public.chat_conversations c
    join public.chat_members a on a.conversation_id = c.id and a.user_id = auth.uid()
    join public.chat_members b on b.conversation_id = c.id and b.user_id = target
   where c.kind = 'direct' limit 1;
  if conv is not null then
    update public.chat_members set archived = false
     where conversation_id = conv and user_id = auth.uid();
    return conv;
  end if;
  -- A brand-new chat needs the other person to be findable right now.
  if not exists (select 1 from public.chat_profiles
                  where user_id = target and findable) then
    raise exception 'not findable';
  end if;
  insert into public.chat_conversations(kind, created_by)
  values ('direct', auth.uid()) returning id into conv;
  insert into public.chat_members(conversation_id, user_id)
  values (conv, auth.uid()), (conv, target);
  return conv;
end $$;

create or replace function public.create_group_chat(title text, member_ids uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare conv uuid; m uuid;
begin
  if auth.uid() is null or coalesce(trim(title), '') = '' then
    raise exception 'title required';
  end if;
  if coalesce(array_length(member_ids, 1), 0) > 50 then
    raise exception 'too many members';
  end if;
  insert into public.chat_conversations(kind, title, created_by)
  values ('group', left(trim(title), 80), auth.uid()) returning id into conv;
  insert into public.chat_members(conversation_id, user_id, role)
  values (conv, auth.uid(), 'admin');
  foreach m in array coalesce(member_ids, '{}') loop
    if m <> auth.uid()
       and not public.is_blocked_pair(auth.uid(), m)
       and exists (select 1 from public.chat_profiles p where p.user_id = m
                     and (p.findable or public.shares_chat_with(m))) then
      insert into public.chat_members(conversation_id, user_id)
      values (conv, m) on conflict do nothing;
    end if;
  end loop;
  return conv;
end $$;

-- ------------------------------------------------------------ send checks
create or replace function public.send_chat_message(
  conv uuid, msg_body text, reply uuid default null, is_forwarded boolean default false,
  att_path text default null, att_name text default null, att_type text default null,
  att_size bigint default null)
returns public.chat_messages language plpgsql security definer set search_path = public as $$
declare row public.chat_messages; recent int;
begin
  if auth.uid() is null or not public.is_chat_member(conv) then
    raise exception 'not a member';
  end if;
  if coalesce(trim(msg_body), '') = '' and att_path is null then
    raise exception 'empty message';
  end if;
  if length(coalesce(msg_body, '')) > 4000 then raise exception 'message too long'; end if;
  if reply is not null and not exists (
       select 1 from public.chat_messages
        where id = reply and conversation_id = conv and deleted_at is null) then
    raise exception 'invalid reply';
  end if;
  if att_path is not null and (
       att_path not like conv::text || '/%'
       or att_path like '%..%'
       or length(att_path) > 512
       or coalesce(att_size, 0) > 10485760
       or length(coalesce(att_name, '')) > 255
       or length(coalesce(att_type, '')) > 127) then
    raise exception 'invalid attachment';
  end if;
  select count(*) into recent from public.chat_messages
   where sender_id = auth.uid() and created_at > now() - interval '1 minute';
  if recent >= 30 then raise exception 'rate limited'; end if;
  if exists (select 1 from public.chat_conversations c
              where c.id = conv and c.kind = 'direct')
     and exists (select 1 from public.chat_members mb
                  where mb.conversation_id = conv and mb.user_id <> auth.uid()
                    and public.is_blocked_pair(auth.uid(), mb.user_id)) then
    raise exception 'blocked';
  end if;
  insert into public.chat_messages(conversation_id, sender_id, body, reply_to,
      forwarded, attachment_path, attachment_name, attachment_type, attachment_size)
  values (conv, auth.uid(), coalesce(msg_body, ''), reply, is_forwarded,
      att_path, att_name, att_type, att_size)
  returning * into row;
  update public.chat_conversations set last_message_at = row.created_at where id = conv;
  update public.chat_members set draft = ''
   where conversation_id = conv and user_id = auth.uid();
  return row;
end $$;

-- Deleted message: purge content AND the stored file row.
create or replace function public.delete_chat_message(msg uuid)
returns void language plpgsql security definer set search_path = public as $$
declare att text;
begin
  select attachment_path into att from public.chat_messages
   where id = msg and sender_id = auth.uid();
  if not found then return; end if;
  delete from public.chat_message_edits where message_id = msg;
  delete from public.chat_reactions where message_id = msg;
  delete from public.chat_starred where message_id = msg;
  update public.chat_messages
     set deleted_at = now(), body = '', attachment_path = null,
         attachment_name = null, attachment_type = null, attachment_size = null,
         reply_to = null
   where id = msg and sender_id = auth.uid();
  update public.chat_messages set reply_to = null where reply_to = msg;
  if att is not null then
    delete from storage.objects
     where bucket_id = 'chat-files' and name = att and owner_id = auth.uid()::text;
  end if;
end $$;

-- ------------------------------------------------------- column-level locks
-- Members may change only their own preferences, never role/joined_at.
revoke update on public.chat_members from authenticated;
grant update (last_read_at, pinned, archived, muted, draft)
  on public.chat_members to authenticated;
-- Conversations/messages/edits are written only through the RPCs above.
revoke insert, update, delete on public.chat_conversations from authenticated;
revoke insert, update, delete on public.chat_messages from authenticated;
revoke insert, update, delete on public.chat_message_edits from authenticated;
revoke insert on public.chat_members from authenticated;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chat_profiles_name_len') then
    alter table public.chat_profiles
      add constraint chat_profiles_name_len check (char_length(display_name) between 1 and 80);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chat_members_draft_len') then
    alter table public.chat_members
      add constraint chat_members_draft_len check (char_length(draft) <= 4000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chat_reactions_emoji_len') then
    alter table public.chat_reactions
      add constraint chat_reactions_emoji_len check (char_length(emoji) between 1 and 16);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chat_blocks_not_self') then
    alter table public.chat_blocks
      add constraint chat_blocks_not_self check (blocker_id <> blocked_id);
  end if;
end $$;

-- Starred: only messages in chats you belong to (no existence oracle).
drop policy if exists "own starred" on public.chat_starred;
create policy "own starred" on public.chat_starred
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (
    select 1 from public.chat_messages m
     where m.id = message_id and m.deleted_at is null
       and public.is_chat_member(m.conversation_id)));

-- Reactions: not on deleted messages.
drop policy if exists "own reactions write" on public.chat_reactions;
create policy "own reactions write" on public.chat_reactions
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (
    select 1 from public.chat_messages m
     where m.id = message_id and m.deleted_at is null
       and public.is_chat_member(m.conversation_id)));

-- ------------------------------------------------------------------ storage
insert into storage.buckets(id, name, public, file_size_limit)
values ('chat-files', 'chat-files', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

drop policy if exists "chat files member read" on storage.objects;
create policy "chat files member read" on storage.objects
  for select to authenticated using (
    bucket_id = 'chat-files'
    and split_part(name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_chat_member((split_part(name, '/', 1))::uuid));
drop policy if exists "chat files member upload" on storage.objects;
create policy "chat files member upload" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'chat-files'
    and split_part(name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_chat_member((split_part(name, '/', 1))::uuid));
-- Only the uploader can delete a chat file (deleted-message purge).
drop policy if exists "chat files owner delete" on storage.objects;
create policy "chat files owner delete" on storage.objects
  for delete to authenticated using (
    bucket_id = 'chat-files' and owner_id = auth.uid()::text);

-- ------------------------------------------------------- token tables locked
do $$
begin
  if to_regclass('public.integration_connections') is not null then
    execute 'alter table public.integration_connections enable row level security';
    execute 'alter table public.integration_connections force row level security';
    execute 'drop policy if exists "owner integration access" on public.integration_connections';
    execute 'revoke all on public.integration_connections from anon, authenticated, public';
    execute 'grant select, insert, update, delete on public.integration_connections to service_role';
  end if;
  if to_regclass('public.google_connections') is not null then
    execute 'alter table public.google_connections enable row level security';
    execute 'alter table public.google_connections force row level security';
    execute 'drop policy if exists "owner can manage own Google connection" on public.google_connections';
    execute 'revoke all on public.google_connections from anon, authenticated, public';
    execute 'grant select, insert, update, delete on public.google_connections to service_role';
  end if;
end $$;

-- ------------------------------------------------- workspace payload ceiling
create or replace function public.prysm_workspace_size_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if pg_column_size(new.payload) > 10485760 then
    raise exception 'workspace payload too large';
  end if;
  return new;
end $$;
drop trigger if exists workspace_state_size_guard on public.workspace_state;
create trigger workspace_state_size_guard
  before insert or update of payload on public.workspace_state
  for each row execute function public.prysm_workspace_size_guard();

-- Backups: cap rows per user even for direct inserts.
create or replace function public.prysm_backup_cap()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.workspace_backups
   where id in (select id from public.workspace_backups
                 where user_id = new.user_id
                 order by created_at desc offset 29);
  return new;
end $$;
drop trigger if exists workspace_backups_cap on public.workspace_backups;
create trigger workspace_backups_cap
  after insert on public.workspace_backups
  for each row execute function public.prysm_backup_cap();

-- ------------------------------------------- anon gets nothing, RLS forced
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('alter table public.%I force row level security', t.tablename);
    execute format('revoke all on public.%I from anon, public', t.tablename);
  end loop;
end $$;
alter default privileges in schema public revoke all on tables from anon, public;
alter default privileges in schema public revoke execute on functions from public;

revoke all on function public.find_chat_user(text), public.start_direct_chat(uuid),
  public.create_group_chat(text, uuid[]),
  public.send_chat_message(uuid, text, uuid, boolean, text, text, text, bigint),
  public.edit_chat_message(uuid, text), public.delete_chat_message(uuid),
  public.is_chat_member(uuid), public.shares_chat_with(uuid),
  public.is_blocked_pair(uuid, uuid) from public, anon;
grant execute on function public.find_chat_user(text), public.start_direct_chat(uuid),
  public.create_group_chat(text, uuid[]),
  public.send_chat_message(uuid, text, uuid, boolean, text, text, text, bigint),
  public.edit_chat_message(uuid, text), public.delete_chat_message(uuid),
  public.is_chat_member(uuid), public.shares_chat_with(uuid),
  public.is_blocked_pair(uuid, uuid) to authenticated;

-- Verify (every row should show true / true):
-- select relname, relrowsecurity, relforcerowsecurity from pg_class
--  where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname;
