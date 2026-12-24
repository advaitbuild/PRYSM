-- OPTIONAL BEHAVIOUR CHANGE: phone search matches only numbers verified in
-- Supabase Auth, so nobody can be found under someone else's number.
-- PRYSM has no SMS verification today, so after running this, search works
-- by email only until phone verification is added. Saved numbers are kept.
drop index if exists public.chat_contacts_phone_idx;

create or replace function public.find_chat_user(query text)
returns table (user_id uuid, display_name text)
language plpgsql security definer set search_path = public as $$
declare q text := lower(trim(query)); digits text; recent int;
begin
  if auth.uid() is null or q = '' or length(q) > 254 then return; end if;
  digits := regexp_replace(q, '[^0-9]', '', 'g');
  if position('@' in q) = 0 and length(digits) < 10 then return; end if;
  select count(*) into recent from public.chat_lookup_log l
   where l.user_id = auth.uid() and l.at > now() - interval '1 hour';
  if recent >= 20 then raise exception 'rate limited'; end if;
  insert into public.chat_lookup_log(user_id) values (auth.uid());
  delete from public.chat_lookup_log l
   where l.user_id = auth.uid() and l.at < now() - interval '1 day';
  return query
    select p.user_id, p.display_name
      from public.chat_profiles p
      join public.chat_contacts c on c.user_id = p.user_id
      join auth.users u on u.id = p.user_id
     where p.findable and p.user_id <> auth.uid()
       and not public.is_blocked_pair(auth.uid(), p.user_id)
       and (c.email_lower = q
         or (position('@' in q) = 0 and u.phone_confirmed_at is not null
             and right(regexp_replace(u.phone, '[^0-9]', '', 'g'), 10) = right(digits, 10)))
     limit 1;
end $$;
revoke all on function public.find_chat_user(text) from public;
grant execute on function public.find_chat_user(text) to authenticated;
