-- Hangtime 0003: manual (dated) scheduling.
--  * busy_skips: "I'm free at this time on this date even though my weekly schedule says busy"
--    (skipping a class on a holiday). Keyed by date + time range, not by weekly block, so
--    editing the weekly schedule later never loses them.
--  * replace_manual_day(): saves one day's hand-painted busy times and skips in one transaction.
-- Manual busy times live in `conflicts` with source = 'manual'.

create table busy_skips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  day date not null,                     -- Pacific calendar date
  start_min smallint not null check (start_min between 480 and 1410 and start_min % 30 = 0),
  end_min smallint not null check (end_min between 510 and 1440 and end_min % 30 = 0),
  check (end_min > start_min)
);

create index busy_skips_user_day_idx on busy_skips (user_id, day);

alter table busy_skips enable row level security;
revoke all on busy_skips from anon, authenticated;
grant select on busy_skips to anon;                         -- no policy lets it see a row
grant select, insert, update, delete on busy_skips to authenticated;

-- Skips carry no labels, and the group needs them to compute who is free.
create policy busy_skips_select on busy_skips
  for select to authenticated using (is_member());
create policy busy_skips_insert_own on busy_skips
  for insert to authenticated with check (user_id = (select auth.uid()) and is_member());
create policy busy_skips_update_own on busy_skips
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy busy_skips_delete_own on busy_skips
  for delete to authenticated using (user_id = (select auth.uid()));

-- Replaces one Pacific day's hand-painted busy times and weekly-skips atomically.
-- Imported calendar events are never touched. Runs as the caller (RLS applies).
-- Times are minutes after Pacific midnight; 1440 means the next midnight.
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
  where (e ->> 'start_min')::int between 480 and 1410
    and (e ->> 'end_min')::int between 510 and 1440
    and (e ->> 'end_min')::int > (e ->> 'start_min')::int;

  delete from busy_skips where user_id = auth.uid() and day = p_day;

  insert into busy_skips (user_id, day, start_min, end_min)
  select auth.uid(), p_day, (s ->> 'start_min')::smallint, (s ->> 'end_min')::smallint
  from jsonb_array_elements(coalesce(p_skips, '[]'::jsonb)) as s;
end;
$$;

revoke all on function replace_manual_day(date, jsonb, jsonb) from public, anon;
grant execute on function replace_manual_day(date, jsonb, jsonb) to authenticated;
