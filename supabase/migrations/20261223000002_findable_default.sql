-- PRYSM Chat: everyone is findable by exact email from the start,
-- until they turn it off in Settings -> Chat.
-- Run once in Supabase SQL Editor. Safe to re-run: re-running never
-- flips back anyone who has since turned findable off themselves.
--
-- Privacy is unchanged otherwise: exact email (or full phone) match
-- only, rate limited, and the email/number is never shown to anyone.

-- Remember who has made their own choice, so defaults never override it.
-- First run only: anyone already switched off made that choice themselves.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public'
                 and table_name = 'chat_profiles' and column_name = 'findable_chosen') then
    alter table public.chat_profiles add column findable_chosen boolean not null default false;
    update public.chat_profiles set findable_chosen = true where not findable;
  end if;
end $$;

-- New profiles start findable.
alter table public.chat_profiles
  alter column findable set default true;

-- Everyone who already has a PRYSM account gets a chat profile and a
-- private contact row, so they are findable even before first opening
-- Chat. The contact email is forced from the auth account by trigger.
insert into public.chat_profiles (user_id, display_name, findable)
select u.id,
       coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
                nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
                'PRYSM user'),
       true
  from auth.users u
on conflict (user_id) do nothing;

insert into public.chat_contacts (user_id)
select u.id from auth.users u
on conflict (user_id) do nothing;

-- Existing profiles who never chose become findable. Anyone who has
-- toggled it themselves (findable_chosen) keeps their choice.
update public.chat_profiles
   set findable = true
 where not findable_chosen
   and not findable;

-- Any later manual toggle is a choice: remember it, so this default
-- (or a re-run of this file) never overrides the person again.
-- SQL Editor runs have no auth.uid(), so the backfill above does not
-- mark anyone as having chosen.
create or replace function public.chat_profiles_mark_findable_chosen()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.findable is distinct from old.findable and auth.uid() is not null then
    new.findable_chosen := true;
  end if;
  return new;
end $$;
drop trigger if exists chat_profiles_mark_findable_chosen on public.chat_profiles;
create trigger chat_profiles_mark_findable_chosen
  before update on public.chat_profiles
  for each row execute function public.chat_profiles_mark_findable_chosen();
