-- PRYSM missing indexes only (2026-12-24 audit).
-- Run once in Supabase SQL Editor. Safe to re-run.
--
-- Audit method: every app query (.from/.eq/.in/.order), every RPC and
-- RLS helper in supabase/migrations, and the delete-account function,
-- compared against existing PKs/unique constraints/indexes.
-- Already covered, so NOT repeated here: workspace_state/google_connections/
-- chat_profiles/chat_contacts by PK user_id; workspace_backups
-- (user_id, created_at desc); chat_members PK (conversation_id, user_id)
-- + (user_id); chat_messages (conversation_id, created_at desc) and
-- (sender_id, created_at desc) for the send rate limit; chat_reactions PK
-- (message_id, user_id, emoji); chat_blocks PK (blocker_id, blocked_id);
-- chat_contacts unique email/phone; chat_lookup_log (user_id, at desc);
-- integration_connections unique (owner_id, provider).
-- Legacy empty tables (tasks/notes/projects/expenses/workspaces) are only
-- touched by account deletion; their owner indexes were deliberately
-- dropped in 20261217164037 and are not re-added for that rare path.

-- Payment methods are always listed as owner_id = ? ORDER BY created_at
-- (app/page.tsx, app/settings/page.tsx x3, backup trigger). The existing
-- (owner_id, active) index cannot provide that order.
create index if not exists payment_methods_owner_created_idx
  on public.payment_methods (owner_id, created_at);

-- Chat list is ORDER BY last_message_at DESC (components/chat-view.tsx).
create index if not exists chat_conversations_last_message_idx
  on public.chat_conversations (last_message_at desc);

-- Account deletion cascades auth.users -> chat_conversations.created_by.
create index if not exists chat_conversations_created_by_idx
  on public.chat_conversations (created_by);

-- Thread + last-message queries filter conversation_id IN/= ? AND
-- deleted_at IS NULL ORDER BY created_at DESC. A partial index keeps
-- only live messages, so it stays smaller than the general conv index.
create index if not exists chat_messages_live_conv_idx
  on public.chat_messages (conversation_id, created_at desc)
  where deleted_at is null;

-- delete_chat_message purges quotes: UPDATE ... WHERE reply_to = ?.
-- Also serves the reply_to foreign key on message deletion.
create index if not exists chat_messages_reply_to_idx
  on public.chat_messages (reply_to)
  where reply_to is not null;

-- Edit history: WHERE message_id = ? ORDER BY edited_at
-- (components/chat-view.tsx); deletes by message_id use it too.
-- This table previously had no index beyond its PK.
create index if not exists chat_message_edits_message_idx
  on public.chat_message_edits (message_id, edited_at);

-- Starred list: WHERE user_id = ? (chat-view). The PK starts with
-- message_id, so it cannot serve a user-only lookup.
create index if not exists chat_starred_user_idx
  on public.chat_starred (user_id, message_id);

-- is_blocked_pair checks both directions; the PK covers
-- (blocker_id, blocked_id) only, so the reverse check needs this.
create index if not exists chat_blocks_blocked_idx
  on public.chat_blocks (blocked_id, blocker_id);

-- Account deletion cascades auth.users -> chat_reactions.user_id;
-- the PK starts with message_id.
create index if not exists chat_reactions_user_idx
  on public.chat_reactions (user_id, message_id);

-- find_chat_user matches phone by last-10-digits expression, which the
-- plain phone_e164 unique index cannot serve. Index the exact
-- expression the RPC filters on.
create index if not exists chat_contacts_phone_suffix_idx
  on public.chat_contacts
  ((right(regexp_replace(phone_e164, '[^0-9]', '', 'g'), 10)))
  where phone_e164 is not null;
