-- Hangtime 0004: let hand-painted busy times run overnight (a party from 10 PM to 2 AM).
-- An event belongs to the Pacific day it STARTS on. Its end is measured in minutes after that
-- day's midnight and may run into the next morning: 1440 = next midnight, up to 1920 = 8 AM.
-- Starts may be any time from 00:00 to 23:30.

create or replace function replace_manual_day(p_day date, p_busy jsonb, p_skips jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  if p_day < today then
    raise exception 'You can only edit today or later.';
  end if;
  if jsonb_array_length(coalesce(p_busy, '[]'::jsonb)) > 60
     or jsonb_array_length(coalesce(p_skips, '[]'::jsonb)) > 64 then
    raise exception 'too many entries';
  end if;

  delete from conflicts
  where user_id = auth.uid()
    and source = 'manual'
    and (starts_at at time zone 'America/Los_Angeles')::date = p_day;

  insert into conflicts (user_id, starts_at, ends_at, label, source)
  select
    auth.uid(),
    (p_day + make_interval(mins => (e ->> 'start_min')::int)) at time zone 'America/Los_Angeles',
    (p_day + make_interval(mins => (e ->> 'end_min')::int)) at time zone 'America/Los_Angeles',
    nullif(left(btrim(e ->> 'label'), 40), ''),
    'manual'
  from jsonb_array_elements(coalesce(p_busy, '[]'::jsonb)) as e
  where (e ->> 'start_min')::int between 0 and 1410
    and (e ->> 'end_min')::int between 30 and 1920
    and (e ->> 'end_min')::int > (e ->> 'start_min')::int;

  delete from busy_skips where user_id = auth.uid() and day = p_day;

  insert into busy_skips (user_id, day, start_min, end_min)
  select auth.uid(), p_day, (s ->> 'start_min')::smallint, (s ->> 'end_min')::smallint
  from jsonb_array_elements(coalesce(p_skips, '[]'::jsonb)) as s;
end;
$$;

revoke all on function replace_manual_day(date, jsonb, jsonb) from public, anon;
grant execute on function replace_manual_day(date, jsonb, jsonb) to authenticated;
