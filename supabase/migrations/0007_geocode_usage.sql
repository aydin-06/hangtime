-- Place search limits: each member may run at most 30 searches a day (Pacific time).
-- Same pattern as bump_chat_usage(). Safe to run twice.

create table if not exists geocode_usage (
  user_id uuid not null references profiles on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (user_id, day)
);

alter table geocode_usage enable row level security;

revoke all on geocode_usage from anon, authenticated;
grant select on geocode_usage to authenticated;            -- writes go through bump_geocode_usage()

drop policy if exists geocode_usage_select on geocode_usage;
create policy geocode_usage_select on geocode_usage
  for select to authenticated using (user_id = (select auth.uid()));

-- Counts one search for today (Pacific time) and returns today's total.
create or replace function bump_geocode_usage()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  d date := (now() at time zone 'America/Los_Angeles')::date;
  total int;
begin
  if not is_member() then
    raise exception 'members only';
  end if;
  insert into geocode_usage (user_id, day, count)
  values (auth.uid(), d, 1)
  on conflict (user_id, day) do update set count = geocode_usage.count + 1
  returning count into total;
  return total;
end;
$$;

revoke all on function bump_geocode_usage() from public, anon;
grant execute on function bump_geocode_usage() to authenticated;
