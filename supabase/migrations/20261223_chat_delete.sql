-- Let a person delete a chat for themselves (removes only their own
-- membership row; everyone else keeps their copy).
drop policy if exists "own member row delete" on public.chat_members;
create policy "own member row delete" on public.chat_members
  for delete to authenticated using (user_id = auth.uid());

-- Deleted messages disappear completely and their content is purged:
-- body, attachment reference, edit history, reactions and stars.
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

-- Purge anything deleted before this migration too.
delete from public.chat_message_edits e
  using public.chat_messages m
  where e.message_id = m.id and m.deleted_at is not null;
delete from public.chat_reactions r
  using public.chat_messages m
  where r.message_id = m.id and m.deleted_at is not null;
delete from public.chat_starred st
  using public.chat_messages m
  where st.message_id = m.id and m.deleted_at is not null;
update public.chat_messages
   set body = '', attachment_path = null, attachment_name = null,
       attachment_type = null, attachment_size = null, reply_to = null
 where deleted_at is not null;
