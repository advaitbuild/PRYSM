-- Chat fixes from the 2026-12-24 audit. Safe to re-run.

-- 1. Deleting an account must not erase other members' conversations.
alter table public.chat_conversations alter column created_by drop not null;
alter table public.chat_conversations drop constraint if exists chat_conversations_created_by_fkey;
alter table public.chat_conversations add constraint chat_conversations_created_by_fkey
  foreign key (created_by) references auth.users(id) on delete set null;

-- 2. Supabase blocks SQL deletes on storage tables; the app removes the file
--    through the Storage API after this function succeeds.
create or replace function public.delete_chat_message(msg uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.chat_messages
                 where id = msg and sender_id = auth.uid()) then
    return;
  end if;
  delete from public.chat_message_edits where message_id = msg;
  delete from public.chat_reactions where message_id = msg;
  delete from public.chat_starred where message_id = msg;
  update public.chat_messages
     set deleted_at = now(), body = '', attachment_path = null,
         attachment_name = null, attachment_type = null, attachment_size = null,
         reply_to = null
   where id = msg and sender_id = auth.uid();
  update public.chat_messages set reply_to = null where reply_to = msg;
end $$;
revoke all on function public.delete_chat_message(uuid) from public;
grant execute on function public.delete_chat_message(uuid) to authenticated;

-- 3. People who left a chat, or are blocked, must not be able to edit old messages.
create or replace function public.edit_chat_message(msg uuid, new_body text)
returns public.chat_messages language plpgsql security definer set search_path = public as $$
declare row public.chat_messages;
begin
  select * into row from public.chat_messages where id = msg;
  if row.id is null or row.sender_id <> auth.uid() or row.deleted_at is not null
     or not public.is_chat_member(row.conversation_id) then
    raise exception 'cannot edit';
  end if;
  if exists (select 1 from public.chat_conversations c
              where c.id = row.conversation_id and c.kind = 'direct')
     and exists (select 1 from public.chat_members mb
                  where mb.conversation_id = row.conversation_id and mb.user_id <> auth.uid()
                    and public.is_blocked_pair(auth.uid(), mb.user_id)) then
    raise exception 'blocked';
  end if;
  if coalesce(trim(new_body), '') = '' or length(new_body) > 4000 then raise exception 'invalid body'; end if;
  insert into public.chat_message_edits(message_id, body) values (msg, row.body);
  update public.chat_messages set body = new_body, edited_at = now() where id = msg returning * into row;
  return row;
end $$;
revoke all on function public.edit_chat_message(uuid, text) from public;
grant execute on function public.edit_chat_message(uuid, text) to authenticated;

-- 4. A direct chat someone removed from their list comes back when a new
--    message arrives, instead of the message silently never reaching them.
create table if not exists public.chat_left_members (
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (conversation_id, user_id)
);
alter table public.chat_left_members enable row level security;
revoke all on public.chat_left_members from anon, authenticated, public;

create or replace function public.chat_remember_left()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- The joins skip rows being removed because the chat or account is going away.
  insert into public.chat_left_members(conversation_id, user_id)
  select c.id, u.id from public.chat_conversations c, auth.users u
   where c.id = old.conversation_id and c.kind = 'direct' and u.id = old.user_id
  on conflict do nothing;
  return old;
end $$;
drop trigger if exists chat_remember_left on public.chat_members;
create trigger chat_remember_left after delete on public.chat_members
  for each row execute function public.chat_remember_left();

create or replace function public.chat_restore_left()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  with back as (
    delete from public.chat_left_members where conversation_id = new.conversation_id returning user_id)
  insert into public.chat_members(conversation_id, user_id)
  select new.conversation_id, user_id from back on conflict do nothing;
  return new;
end $$;
drop trigger if exists chat_restore_left on public.chat_messages;
create trigger chat_restore_left after insert on public.chat_messages
  for each row execute function public.chat_restore_left();
