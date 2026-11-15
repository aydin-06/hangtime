-- Hangtime: complete schema, functions, views, RLS and triggers.
-- Run this whole file once in the Supabase SQL editor.
-- Membership is keyed on auth.users.id only. Email addresses are never stored here.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table group_settings (
  id int primary key default 1 check (id = 1),
  name text not null default 'Hangtime',
  -- 12 random hex characters (48 bits) from the built-in CSPRNG-backed uuid generator
  invite_code text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  center_lat double precision not null default 37.4275,
  center_lng double precision not null default -122.1697,
  default_zoom int not null default 15
);
insert into group_settings default values;

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 30),
  color text not null check (color in (
    '#D9673F','#2F5D50','#F2B84B','#4B7BB5','#8C5FA8',
    '#C2577A','#5FA39A','#A67C52','#6C8F3C','#3D4F8C'
  )),
  share_details boolean not null default false,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table busy_blocks (             -- recurring weekly
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_min smallint not null check (start_min between 480 and 1410 and start_min % 30 = 0),
  end_min smallint not null check (end_min between 510 and 1440 and end_min % 30 = 0),
  label text check (char_length(label) <= 40),
  check (end_min > start_min)
);

create table conflicts (               -- one-off, dated
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  label text check (char_length(label) <= 40),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table homes (
  user_id uuid primary key references profiles on delete cascade,
  label text not null check (char_length(label) <= 40),   -- building name, never a room
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now()
);

create table places (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  description text check (char_length(description) <= 280),
  category text not null check (category in
    ('food','coffee','study','outdoors','sports','games','late_night','other')),
  indoor boolean not null default false,
  min_group int not null default 2,
  max_group int,
  hours jsonb,   -- null = always open; else {"0":[[480,1320]], ... "6":[]} keyed by day_of_week, minute ranges
  lat double precision not null,
  lng double precision not null,
  created_by uuid references profiles on delete set null,
  created_at timestamptz not null default now()
);

create table plans (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  description text check (char_length(description) <= 500),
  place_id uuid references places on delete set null,
  custom_location text check (char_length(custom_location) <= 80),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  min_in int not null default 3,
  status text not null default 'proposed' check (status in ('proposed','confirmed','cancelled')),
  created_via text not null default 'manual' check (created_via in ('manual','bot')),
  created_by uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,            -- set when cancelled; drives the 24-hour "struck-through" window
  check (ends_at > starts_at),
  check (place_id is not null or custom_location is not null)
);

create table plan_rsvps (
  plan_id uuid not null references plans on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  response text not null check (response in ('in','maybe','out')),
  updated_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);

create table chat_usage (              -- daily cap on chatbot messages
  user_id uuid not null references profiles on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (user_id, day)
);

create index busy_blocks_user_idx on busy_blocks (user_id);
create index conflicts_user_starts_idx on conflicts (user_id, starts_at);
create index plans_starts_idx on plans (starts_at);
create index plan_rsvps_user_idx on plan_rsvps (user_id);
create index places_created_by_idx on places (created_by);
create index plans_place_idx on plans (place_id);
create index plans_created_by_idx on plans (created_by);

-- ---------------------------------------------------------------------------
-- 2. Helper functions
-- ---------------------------------------------------------------------------

create or replace function is_member()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from profiles where id = auth.uid());
$$;

create or replace function is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from profiles where id = auth.uid() and is_admin);
$$;

-- Joins the group. The first member becomes the admin.
create or replace function redeem_invite(code text, display_name text)
returns profiles
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  clean_name text := btrim(display_name);
  colors text[] := array[
    '#D9673F','#2F5D50','#F2B84B','#4B7BB5','#8C5FA8',
    '#C2577A','#5FA39A','#A67C52','#6C8F3C','#3D4F8C'
  ];
  member_count int;
  picked text;
  result profiles;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if exists (select 1 from profiles where id = uid) then
    raise exception 'already a member';
  end if;
  if lower(btrim(code)) is distinct from
     (select lower(g.invite_code) from group_settings g where g.id = 1) then
    raise exception 'invalid invite code';
  end if;
  if clean_name is null or char_length(clean_name) not between 1 and 30 then
    raise exception 'display name must be 1 to 30 characters';
  end if;

  perform pg_advisory_xact_lock(724301);  -- serialise joins so only one first member exists

  select count(*) into member_count from profiles;

  select t.c into picked
  from unnest(colors) with ordinality as t(c, i)
  where t.c not in (select p.color from profiles p)
  order by t.i
  limit 1;
  if picked is null then
    picked := colors[(member_count % array_length(colors, 1)) + 1];
  end if;

  insert into profiles (id, display_name, color, is_admin)
  values (uid, clean_name, picked, member_count = 0)
  returning * into result;

  return result;
end;
$$;

create or replace function rotate_invite_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  new_code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  if not is_admin() then
    raise exception 'admin only';
  end if;
  update group_settings set invite_code = new_code where id = 1;
  return new_code;
end;
$$;

create or replace function remove_member(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'admin only';
  end if;
  if target = auth.uid() then
    raise exception 'you cannot remove yourself';
  end if;
  delete from profiles where id = target;
end;
$$;

-- Counts one chatbot message for today (Pacific time) and returns today's total.
create or replace function bump_chat_usage()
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
  insert into chat_usage (user_id, day, count)
  values (auth.uid(), d, 1)
  on conflict (user_id, day) do update set count = chat_usage.count + 1
  returning count into total;
  return total;
end;
$$;

-- Replaces the caller's weekly busy blocks for the given days in one transaction.
-- Runs as the caller, so row-level security still applies.
create or replace function replace_busy_blocks(p_days smallint[], p_blocks jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from busy_blocks
  where user_id = auth.uid() and day_of_week = any (p_days);

  insert into busy_blocks (user_id, day_of_week, start_min, end_min, label)
  select
    auth.uid(),
    (b ->> 'day_of_week')::smallint,
    (b ->> 'start_min')::smallint,
    (b ->> 'end_min')::smallint,
    nullif(btrim(b ->> 'label'), '')
  from jsonb_array_elements(coalesce(p_blocks, '[]'::jsonb)) as b
  where (b ->> 'day_of_week')::smallint = any (p_days);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Triggers: auto-confirm plans, auto-RSVP the creator
-- ---------------------------------------------------------------------------

create or replace function confirm_plan_if_ready(p_plan uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update plans p
  set status = 'confirmed'
  where p.id = p_plan
    and p.status = 'proposed'
    and (select count(*) from plan_rsvps r
         where r.plan_id = p.id and r.response = 'in') >= p.min_in;
end;
$$;

create or replace function plan_rsvp_after_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform confirm_plan_if_ready(new.plan_id);
  return null;
end;
$$;

create trigger plan_rsvps_autoconfirm
after insert or update on plan_rsvps
for each row execute function plan_rsvp_after_write();

create or replace function plan_after_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into plan_rsvps (plan_id, user_id, response)
  values (new.id, new.created_by, 'in')
  on conflict (plan_id, user_id) do nothing;
  return null;
end;
$$;

create trigger plans_creator_rsvp
after insert on plans
for each row execute function plan_after_insert();

-- Lowering min_in on an existing plan can also confirm it. Never moves it back.
create or replace function plan_after_min_in_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform confirm_plan_if_ready(new.id);
  return null;
end;
$$;

create trigger plans_min_in_changed
after update of min_in on plans
for each row execute function plan_after_min_in_change();

-- ---------------------------------------------------------------------------
-- 4. Row-level security
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 4a. Table privileges (explicit, so this works whether or not the project's
--     Data API auto-exposes new tables). Row-level security below decides rows.
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

revoke all on group_settings, profiles, busy_blocks, conflicts, homes, places,
  plans, plan_rsvps, chat_usage from anon, authenticated;

-- anon can only attempt reads, and no policy lets it see any row.
grant select on group_settings, profiles, busy_blocks, conflicts, homes, places,
  plans, plan_rsvps, chat_usage to anon;

grant select on group_settings to authenticated;                    -- admins only, via RLS
grant select on profiles to authenticated;
grant update (display_name, color, share_details) on profiles to authenticated;
grant select, insert, update, delete on busy_blocks, conflicts, homes, places,
  plans, plan_rsvps to authenticated;
grant select on chat_usage to authenticated;                        -- writes go through bump_chat_usage()

-- ---------------------------------------------------------------------------
-- 4b. Row-level security
-- ---------------------------------------------------------------------------

alter table group_settings enable row level security;
alter table profiles       enable row level security;
alter table busy_blocks    enable row level security;
alter table conflicts      enable row level security;
alter table homes          enable row level security;
alter table places         enable row level security;
alter table plans          enable row level security;
alter table plan_rsvps     enable row level security;
alter table chat_usage     enable row level security;

-- group_settings: admins only (the invite code lives here). Members read name
-- and map centre through the group_public view below. Writes go through functions.
create policy group_settings_admin_select on group_settings
  for select to authenticated using (is_admin());

-- profiles: members read; users edit their own row. is_admin is never client-writable.
create policy profiles_select on profiles
  for select to authenticated using (id = (select auth.uid()) or is_member());
create policy profiles_update_own on profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

revoke insert, delete, update on profiles from authenticated, anon;
grant update (display_name, color, share_details) on profiles to authenticated;

-- busy_blocks / conflicts: own rows only. Everyone else reads through the views.
create policy busy_blocks_own on busy_blocks
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy conflicts_own on conflicts
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- homes: members read, own row write
create policy homes_select on homes
  for select to authenticated using (is_member());
create policy homes_insert_own on homes
  for insert to authenticated
  with check (user_id = (select auth.uid()) and is_member());
create policy homes_update_own on homes
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy homes_delete_own on homes
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- places: members read and insert; creator or admin edits and deletes
create policy places_select on places
  for select to authenticated using (is_member());
create policy places_insert on places
  for insert to authenticated
  with check (is_member() and created_by = (select auth.uid()));
create policy places_update on places
  for update to authenticated
  using (created_by = (select auth.uid()) or is_admin())
  with check (created_by = (select auth.uid()) or is_admin());
create policy places_delete on places
  for delete to authenticated
  using (created_by = (select auth.uid()) or is_admin());

-- plans: members read and insert; creator or admin edits and deletes
create policy plans_select on plans
  for select to authenticated using (is_member());
create policy plans_insert on plans
  for insert to authenticated
  with check (is_member() and created_by = (select auth.uid()));
create policy plans_update on plans
  for update to authenticated
  using (created_by = (select auth.uid()) or is_admin())
  with check (created_by = (select auth.uid()) or is_admin());
create policy plans_delete on plans
  for delete to authenticated
  using (created_by = (select auth.uid()) or is_admin());

-- plan_rsvps: members read; own row write, only while the plan is open
create policy plan_rsvps_select on plan_rsvps
  for select to authenticated using (is_member());
create policy plan_rsvps_insert on plan_rsvps
  for insert to authenticated
  with check (
    user_id = (select auth.uid()) and is_member()
    and exists (select 1 from plans p
                where p.id = plan_id and p.starts_at > now() and p.status <> 'cancelled')
  );
create policy plan_rsvps_update on plan_rsvps
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from plans p
                where p.id = plan_id and p.starts_at > now() and p.status <> 'cancelled')
  );
create policy plan_rsvps_delete on plan_rsvps
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- chat_usage: read own row; writes only through bump_chat_usage()
create policy chat_usage_select_own on chat_usage
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on chat_usage from authenticated, anon;

-- ---------------------------------------------------------------------------
-- 5. Views
-- ---------------------------------------------------------------------------
-- These run with the migration role's rights (the default for views) so they
-- can read every member's rows, but they only return rows to members, and they
-- blank out labels unless the row is the caller's own or its owner opted in.

create view group_public with (security_barrier = true) as
  select g.name, g.center_lat, g.center_lng, g.default_zoom
  from group_settings g
  where is_member();

create view group_busy_blocks with (security_barrier = true) as
  select
    b.id,
    b.user_id,
    b.day_of_week,
    b.start_min,
    b.end_min,
    case when b.user_id = auth.uid() or p.share_details then b.label else null end as label
  from busy_blocks b
  join profiles p on p.id = b.user_id
  where is_member();

create view group_conflicts with (security_barrier = true) as
  select
    c.id,
    c.user_id,
    c.starts_at,
    c.ends_at,
    case when c.user_id = auth.uid() or p.share_details then c.label else null end as label
  from conflicts c
  join profiles p on p.id = c.user_id
  where is_member();

-- Views are read-only for clients.
revoke insert, update, delete, truncate on group_public, group_busy_blocks, group_conflicts
  from anon, authenticated;
revoke select on group_public, group_busy_blocks, group_conflicts from anon;
grant select on group_public, group_busy_blocks, group_conflicts to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Function permissions: signed-in users only, never anon
-- ---------------------------------------------------------------------------

revoke all on function is_member() from public, anon;
revoke all on function is_admin() from public, anon;
revoke all on function redeem_invite(text, text) from public, anon;
revoke all on function rotate_invite_code() from public, anon;
revoke all on function remove_member(uuid) from public, anon;
revoke all on function bump_chat_usage() from public, anon;
revoke all on function replace_busy_blocks(smallint[], jsonb) from public, anon;
revoke all on function confirm_plan_if_ready(uuid) from public, anon, authenticated;

revoke all on function plan_rsvp_after_write() from public, anon, authenticated;
revoke all on function plan_after_insert() from public, anon, authenticated;
revoke all on function plan_after_min_in_change() from public, anon, authenticated;

grant execute on function is_member() to authenticated;
grant execute on function is_admin() to authenticated;
grant execute on function redeem_invite(text, text) to authenticated;
grant execute on function rotate_invite_code() to authenticated;
grant execute on function remove_member(uuid) to authenticated;
grant execute on function bump_chat_usage() to authenticated;
grant execute on function replace_busy_blocks(smallint[], jsonb) to authenticated;
