-- PRYSM Chat: private messaging inside PRYSM (Supabase, same account).
-- Run once in Supabase SQL Editor. Safe to re-run.

create extension if not exists pgcrypto;

create table if not exists public.chat_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'PRYSM user',
  email_lower text,
  phone_e164 text,
  findable boolean not null default false,
  read_receipts boolean not null default true,
  quiet_enabled boolean not null default false,
  quiet_start time not null default '22:00',
  quiet_end time not null default '07:00',
  updated_at timestamptz not null default now()
);
create unique index if not exists chat_profiles_email_idx on public.chat_profiles(email_lower) where email_lower is not null;
create unique index if not exists chat_profiles_phone_idx on public.chat_profiles(phone_e164) where phone_e164 is not null;

create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct','group')),
  title text,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table if not exists public.chat_members (
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member',
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  pinned boolean not null default false,
  archived boolean not null default false,
  muted boolean not null default false,
  draft text not null default '',
  primary key (conversation_id, user_id)
);
create index if not exists chat_members_user_idx on public.chat_members(user_id);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '',
  reply_to uuid references public.chat_messages(id) on delete set null,
  forwarded boolean not null default false,
  attachment_path text,
  attachment_name text,
  attachment_type text,
  attachment_size bigint,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_conv_idx on public.chat_messages(conversation_id, created_at desc);
create index if not exists chat_messages_sender_idx on public.chat_messages(sender_id, created_at desc);

create table if not exists public.chat_message_edits (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  body text not null,
  edited_at timestamptz not null default now()
);

create table if not exists public.chat_reactions (
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create table if not exists public.chat_starred (
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table if not exists public.chat_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

-- Helpers (security definer so RLS policies do not recurse)
create or replace function public.is_chat_member(conv uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.chat_members where conversation_id = conv and user_id = auth.uid());
$$;

create or replace function public.shares_chat_with(other uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.chat_members a join public.chat_members b
      on a.conversation_id = b.conversation_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

create or replace function public.is_blocked_pair(a uuid, b uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.chat_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

alter table public.chat_profiles enable row level security;
alter table public.chat_conversations enable row level security;
alter table public.chat_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_message_edits enable row level security;
alter table public.chat_reactions enable row level security;
alter table public.chat_starred enable row level security;
alter table public.chat_blocks enable row level security;

drop policy if exists "own or shared chat profile" on public.chat_profiles;
create policy "own or shared chat profile" on public.chat_profiles
  for select to authenticated using (user_id = auth.uid() or public.shares_chat_with(user_id));
drop policy if exists "own chat profile write" on public.chat_profiles;
create policy "own chat profile write" on public.chat_profiles
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "member conversations" on public.chat_conversations;
create policy "member conversations" on public.chat_conversations
  for select to authenticated using (public.is_chat_member(id));
drop policy if exists "creator conversations" on public.chat_conversations;
create policy "creator conversations" on public.chat_conversations
  for insert to authenticated with check (created_by = auth.uid());

drop policy if exists "member rows visible to members" on public.chat_members;
create policy "member rows visible to members" on public.chat_members
  for select to authenticated using (public.is_chat_member(conversation_id));
drop policy if exists "own member row update" on public.chat_members;
create policy "own member row update" on public.chat_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "member messages read" on public.chat_messages;
create policy "member messages read" on public.chat_messages
  for select to authenticated using (public.is_chat_member(conversation_id));
-- Inserts/edits go through RPCs below (rate limit + block checks); no direct write policy.

drop policy if exists "member edits read" on public.chat_message_edits;
create policy "member edits read" on public.chat_message_edits
  for select to authenticated using (exists (
    select 1 from public.chat_messages m where m.id = message_id and public.is_chat_member(m.conversation_id)));

drop policy if exists "member reactions read" on public.chat_reactions;
create policy "member reactions read" on public.chat_reactions
  for select to authenticated using (exists (
    select 1 from public.chat_messages m where m.id = message_id and public.is_chat_member(m.conversation_id)));
drop policy if exists "own reactions write" on public.chat_reactions;
create policy "own reactions write" on public.chat_reactions
  for all to authenticated using (user_id = auth.uid()) with check (
    user_id = auth.uid() and exists (
      select 1 from public.chat_messages m where m.id = message_id and public.is_chat_member(m.conversation_id)));

drop policy if exists "own starred" on public.chat_starred;
create policy "own starred" on public.chat_starred
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own blocks" on public.chat_blocks;
create policy "own blocks" on public.chat_blocks
  for all to authenticated using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

grant select, insert, update, delete on public.chat_profiles, public.chat_conversations,
  public.chat_members, public.chat_messages, public.chat_message_edits,
  public.chat_reactions, public.chat_starred, public.chat_blocks to authenticated;

-- Exact-match discovery only, and only for people who opted in.
create or replace function public.find_chat_user(query text)
returns table (user_id uuid, display_name text)
language plpgsql security definer set search_path = public as $$
declare q text := lower(trim(query)); digits text;
begin
  if auth.uid() is null or q = '' then return; end if;
  digits := regexp_replace(q, '[^0-9+]', '', 'g');
  return query
    select p.user_id, p.display_name from public.chat_profiles p
    where p.findable and p.user_id <> auth.uid()
      and not public.is_blocked_pair(auth.uid(), p.user_id)
      and (p.email_lower = q
        or (length(digits) >= 10 and p.phone_e164 is not null
            and right(regexp_replace(p.phone_e164, '[^0-9]', '', 'g'), 10) = right(regexp_replace(digits, '[^0-9]', '', 'g'), 10)))
    limit 1;
end $$;

create or replace function public.start_direct_chat(target uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  if auth.uid() is null or target = auth.uid() then raise exception 'invalid target'; end if;
  if public.is_blocked_pair(auth.uid(), target) then raise exception 'blocked'; end if;
  if not exists (select 1 from public.chat_profiles where user_id = target) then raise exception 'not found'; end if;
  select c.id into conv from public.chat_conversations c
    join public.chat_members a on a.conversation_id = c.id and a.user_id = auth.uid()
    join public.chat_members b on b.conversation_id = c.id and b.user_id = target
    where c.kind = 'direct' limit 1;
  if conv is not null then
    update public.chat_members set archived = false where conversation_id = conv and user_id = auth.uid();
    return conv;
  end if;
  insert into public.chat_conversations(kind, created_by) values ('direct', auth.uid()) returning id into conv;
  insert into public.chat_members(conversation_id, user_id) values (conv, auth.uid()), (conv, target);
  return conv;
end $$;

create or replace function public.create_group_chat(title text, member_ids uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare conv uuid; m uuid;
begin
  if auth.uid() is null or coalesce(trim(title), '') = '' then raise exception 'title required'; end if;
  insert into public.chat_conversations(kind, title, created_by)
    values ('group', left(trim(title), 80), auth.uid()) returning id into conv;
  insert into public.chat_members(conversation_id, user_id, role) values (conv, auth.uid(), 'admin');
  foreach m in array coalesce(member_ids, '{}') loop
    if m <> auth.uid() and exists (select 1 from public.chat_profiles where user_id = m)
       and not public.is_blocked_pair(auth.uid(), m) then
      insert into public.chat_members(conversation_id, user_id) values (conv, m)
        on conflict do nothing;
    end if;
  end loop;
  return conv;
end $$;

create or replace function public.send_chat_message(
  conv uuid, msg_body text, reply uuid default null, is_forwarded boolean default false,
  att_path text default null, att_name text default null, att_type text default null, att_size bigint default null)
returns public.chat_messages language plpgsql security definer set search_path = public as $$
declare row public.chat_messages; recent int;
begin
  if auth.uid() is null or not public.is_chat_member(conv) then raise exception 'not a member'; end if;
  if coalesce(trim(msg_body), '') = '' and att_path is null then raise exception 'empty message'; end if;
  if length(coalesce(msg_body, '')) > 4000 then raise exception 'message too long'; end if;
  select count(*) into recent from public.chat_messages
    where sender_id = auth.uid() and created_at > now() - interval '1 minute';
  if recent >= 30 then raise exception 'rate limited'; end if;
  if exists (select 1 from public.chat_conversations c where c.id = conv and c.kind = 'direct')
     and exists (select 1 from public.chat_members mb where mb.conversation_id = conv
       and mb.user_id <> auth.uid() and public.is_blocked_pair(auth.uid(), mb.user_id)) then
    raise exception 'blocked';
  end if;
  insert into public.chat_messages(conversation_id, sender_id, body, reply_to, forwarded,
      attachment_path, attachment_name, attachment_type, attachment_size)
    values (conv, auth.uid(), coalesce(msg_body, ''), reply, is_forwarded, att_path, att_name, att_type, att_size)
    returning * into row;
  update public.chat_conversations set last_message_at = row.created_at where id = conv;
  update public.chat_members set draft = '' where conversation_id = conv and user_id = auth.uid();
  return row;
end $$;

create or replace function public.edit_chat_message(msg uuid, new_body text)
returns public.chat_messages language plpgsql security definer set search_path = public as $$
declare row public.chat_messages;
begin
  select * into row from public.chat_messages where id = msg;
  if row.id is null or row.sender_id <> auth.uid() or row.deleted_at is not null then
    raise exception 'cannot edit';
  end if;
  if coalesce(trim(new_body), '') = '' or length(new_body) > 4000 then raise exception 'invalid body'; end if;
  insert into public.chat_message_edits(message_id, body) values (msg, row.body);
  update public.chat_messages set body = new_body, edited_at = now() where id = msg returning * into row;
  return row;
end $$;

create or replace function public.delete_chat_message(msg uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.chat_messages set deleted_at = now(), body = '', attachment_path = null
    where id = msg and sender_id = auth.uid();
end $$;

revoke all on function public.find_chat_user(text), public.start_direct_chat(uuid),
  public.create_group_chat(text, uuid[]),
  public.send_chat_message(uuid, text, uuid, boolean, text, text, text, bigint),
  public.edit_chat_message(uuid, text), public.delete_chat_message(uuid) from public;
grant execute on function public.find_chat_user(text), public.start_direct_chat(uuid),
  public.create_group_chat(text, uuid[]),
  public.send_chat_message(uuid, text, uuid, boolean, text, text, text, bigint),
  public.edit_chat_message(uuid, text), public.delete_chat_message(uuid) to authenticated;

-- Private attachment bucket; path is <conversation_id>/<file>
insert into storage.buckets(id, name, public) values ('chat-files', 'chat-files', false)
  on conflict (id) do nothing;
drop policy if exists "chat files member read" on storage.objects;
create policy "chat files member read" on storage.objects
  for select to authenticated using (bucket_id = 'chat-files'
    and public.is_chat_member((split_part(name, '/', 1))::uuid));
drop policy if exists "chat files member upload" on storage.objects;
create policy "chat files member upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'chat-files'
    and public.is_chat_member((split_part(name, '/', 1))::uuid));

-- Realtime
do $$
begin
  begin alter publication supabase_realtime add table public.chat_messages; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.chat_reactions; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.chat_members; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.chat_conversations; exception when duplicate_object then null; end;
end $$;
