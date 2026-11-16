-- Hangtime Phase 2: adventure posts and the collage wall, trips, the trip planner role,
-- trip edit approvals, and trip-tagged plans.
-- (Phase 1 used 0001 to 0004. Phase 2 starts at 0005 so no applied migration is edited.)

-- ---------------------------------------------------------------------------
-- 1. Roles and group name
-- ---------------------------------------------------------------------------

-- Never client-writable: profiles' column-level UPDATE grant only covers
-- display_name, color and share_details.
alter table profiles add column is_trip_planner boolean not null default false;
update group_settings set name = 'Goonbeams';

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------

create table posts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  body text not null default '' check (char_length(body) <= 4000),   -- the author's words
  happened_on date not null,
  location_text text check (char_length(location_text) <= 80),
  place_id uuid references places on delete set null,
  plan_id uuid references plans on delete set null,
  hidden boolean not null default false,
  created_by uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  storage_path text not null unique,
  thumb_path text,                       -- image thumbnail or video poster frame
  width int,
  height int,
  duration_s numeric,
  bytes bigint not null,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table post_people (               -- who was there
  post_id uuid not null references posts on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  primary key (post_id, user_id)
);

create table wall_pieces (               -- what appears on the Home collage
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts on delete cascade,
  kind text not null check (kind in ('photo', 'video', 'note', 'caption')),
  media_id uuid references post_media on delete cascade,   -- photo, video
  text text check (char_length(text) <= 160),              -- note, caption
  size text not null default 'm' check (size in ('s', 'm', 'l')),
  tilt smallint not null default 0 check (tilt between -6 and 6),
  sort int not null,
  pinned boolean not null default false,
  source text not null default 'auto' check (source in ('auto', 'claude', 'manual')),
  created_at timestamptz not null default now()
);

create table trips (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,40}$'),
  name text not null check (char_length(name) between 1 and 60),
  destination text check (char_length(destination) <= 80),
  start_date date not null,
  end_date date not null,
  timezone text not null default 'America/Los_Angeles',
  summary text check (char_length(summary) <= 2000),
  archived_at timestamptz,
  created_by uuid references profiles on delete set null,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

insert into trips (slug, name, destination, start_date, end_date, timezone) values
  ('tahoe', 'Tahoe', 'Lake Tahoe', '2027-01-08', '2027-01-10', 'America/Los_Angeles'),
  ('rio',   'Rio',   'Rio de Janeiro', '2027-03-21', '2027-03-28', 'America/Sao_Paulo');

create table trip_ideas (                -- "what we should do"
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  note text check (char_length(note) <= 500),
  url text check (char_length(url) <= 500),
  created_by uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now()
);

create table trip_idea_votes (
  idea_id uuid not null references trip_ideas on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  primary key (idea_id, user_id)
);

create table trip_items (                -- shared details; edits need approval
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  kind text not null check (kind in ('lodging', 'itinerary', 'info')),
  title text not null check (char_length(title) between 1 and 80),
  body text check (char_length(body) <= 2000),
  location text check (char_length(location) <= 120),
  url text check (char_length(url) <= 500),
  starts_at timestamp,                   -- trip-local clock time, no zone
  ends_at timestamp,
  idea_id uuid references trip_ideas on delete set null,
  sort int not null default 0,
  updated_by uuid references profiles on delete set null,
  updated_at timestamptz not null default now()
);

create table trip_optouts (              -- everyone is invited; a row means "not going"
  trip_id uuid not null references trips on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create table trip_travel (               -- each person's own arrival and departure
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  direction text not null check (direction in ('arriving', 'leaving')),
  mode text not null default 'flight' check (mode in ('flight', 'car', 'other')),
  carrier text check (char_length(carrier) <= 40),
  number text check (char_length(number) <= 12),
  from_place text check (char_length(from_place) <= 60),
  to_place text check (char_length(to_place) <= 60),
  departs_at timestamp,                  -- local clock time as entered
  arrives_at timestamp,
  note text check (char_length(note) <= 200),
  updated_at timestamptz not null default now()
);

create table trip_change_requests (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  target text not null check (target in ('trip', 'item')),
  action text not null check (action in ('create', 'update', 'delete')),
  item_id uuid,
  payload jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  proposed_by uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),
  reviewed_by uuid references profiles on delete set null,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 200)
);

alter table plans add column trip_id uuid references trips on delete set null;

-- ---------------------------------------------------------------------------
-- 3. Indexes
-- ---------------------------------------------------------------------------

create index posts_happened_on_idx on posts (happened_on desc);
create index posts_created_by_idx on posts (created_by);
create index posts_place_idx on posts (place_id);
create index posts_plan_idx on posts (plan_id);
create index post_media_post_idx on post_media (post_id, sort);
create index post_people_user_idx on post_people (user_id);
create index wall_pieces_sort_idx on wall_pieces (sort);
create index wall_pieces_post_idx on wall_pieces (post_id);
create index wall_pieces_media_idx on wall_pieces (media_id);
create index trips_start_idx on trips (start_date);
create index trips_created_by_idx on trips (created_by);
create index trip_items_trip_idx on trip_items (trip_id, kind, sort);
create index trip_items_idea_idx on trip_items (idea_id);
create index trip_travel_trip_user_idx on trip_travel (trip_id, user_id);
create unique index trip_travel_one_per_direction_idx on trip_travel (trip_id, user_id, direction);
create index trip_ideas_trip_idx on trip_ideas (trip_id);
create index trip_ideas_created_by_idx on trip_ideas (created_by);
create index trip_idea_votes_user_idx on trip_idea_votes (user_id);
create index trip_optouts_user_idx on trip_optouts (user_id);
create index trip_change_requests_status_idx on trip_change_requests (status, created_at);
create index trip_change_requests_trip_idx on trip_change_requests (trip_id);
create index trip_change_requests_proposer_idx on trip_change_requests (proposed_by);
create index plans_trip_idx on plans (trip_id);

-- ---------------------------------------------------------------------------
-- 4. Role helpers
-- ---------------------------------------------------------------------------

-- Every admin is automatically a trip planner; a trip planner is not an admin.
create or replace function is_trip_planner()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and (is_admin or is_trip_planner)
  );
$$;

create or replace function set_trip_planner(target uuid, value boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'admin only';
  end if;
  update profiles set is_trip_planner = value where id = target;
end;
$$;

-- A trip is past when its end date is before today in the trip's own time zone, or it was archived.
create or replace function trip_is_past(p_trip uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(
    (select t.archived_at is not null or t.end_date < (now() at time zone t.timezone)::date
     from trips t where t.id = p_trip),
    false);
$$;

-- ---------------------------------------------------------------------------
-- 5. Trip changes: members propose, trip planners approve
-- ---------------------------------------------------------------------------

-- Keeps only whitelisted fields and checks their types and lengths. Raises on bad input.
create or replace function trip_clean_payload(p_target text, p_action text, p_payload jsonb)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  allowed text[];
  k text;
  clean jsonb := '{}'::jsonb;
  src jsonb := coalesce(p_payload, '{}'::jsonb);
begin
  if p_action = 'delete' then
    return '{}'::jsonb;
  end if;

  allowed := case p_target
    when 'trip' then array['name', 'destination', 'start_date', 'end_date', 'timezone', 'summary']
    else array['kind', 'title', 'body', 'location', 'url', 'starts_at', 'ends_at', 'sort']
  end;

  for k in select jsonb_object_keys(src) loop
    if k = any (allowed) then
      clean := clean || jsonb_build_object(k, src -> k);
    end if;
  end loop;

  if p_target = 'trip' then
    if clean ? 'name' and coalesce(char_length(clean ->> 'name'), 0) not between 1 and 60 then
      raise exception 'The name must be 1 to 60 characters.';
    end if;
    if clean ? 'destination' and char_length(coalesce(clean ->> 'destination', '')) > 80 then
      raise exception 'The destination can be up to 80 characters.';
    end if;
    if clean ? 'summary' and char_length(coalesce(clean ->> 'summary', '')) > 2000 then
      raise exception 'The summary can be up to 2,000 characters.';
    end if;
    if clean ? 'start_date' then perform (clean ->> 'start_date')::date; end if;
    if clean ? 'end_date' then perform (clean ->> 'end_date')::date; end if;
    if clean ? 'timezone' and not exists (select 1 from pg_timezone_names where name = clean ->> 'timezone') then
      raise exception 'That time zone is not recognised.';
    end if;
  else
    if clean ? 'kind' and (clean ->> 'kind') not in ('lodging', 'itinerary', 'info') then
      raise exception 'Unknown kind.';
    end if;
    if clean ? 'title' and coalesce(char_length(clean ->> 'title'), 0) not between 1 and 80 then
      raise exception 'The title must be 1 to 80 characters.';
    end if;
    if clean ? 'body' and char_length(coalesce(clean ->> 'body', '')) > 2000 then
      raise exception 'The notes can be up to 2,000 characters.';
    end if;
    if clean ? 'location' and char_length(coalesce(clean ->> 'location', '')) > 120 then
      raise exception 'The location can be up to 120 characters.';
    end if;
    if clean ? 'url' and clean ->> 'url' is not null
       and (char_length(clean ->> 'url') > 500 or (clean ->> 'url') !~* '^https?://') then
      raise exception 'Links must start with http:// or https:// and be under 500 characters.';
    end if;
    if clean ? 'starts_at' then perform (clean ->> 'starts_at')::timestamp; end if;
    if clean ? 'ends_at' then perform (clean ->> 'ends_at')::timestamp; end if;
    if clean ? 'sort' then perform (clean ->> 'sort')::int; end if;
  end if;
  return clean;
end;
$$;

-- Applies an already-cleaned change. Internal: not callable through the API.
create or replace function trip_apply_change(
  p_trip uuid, p_target text, p_action text, p_item uuid, p_payload jsonb, p_actor uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  if p_target = 'trip' then
    update trips set
      name = case when p_payload ? 'name' then p_payload ->> 'name' else name end,
      destination = case when p_payload ? 'destination' then p_payload ->> 'destination' else destination end,
      start_date = case when p_payload ? 'start_date' then (p_payload ->> 'start_date')::date else start_date end,
      end_date = case when p_payload ? 'end_date' then (p_payload ->> 'end_date')::date else end_date end,
      timezone = case when p_payload ? 'timezone' then p_payload ->> 'timezone' else timezone end,
      summary = case when p_payload ? 'summary' then p_payload ->> 'summary' else summary end
    where id = p_trip;
    return;
  end if;

  if p_action = 'create' then
    insert into trip_items (trip_id, kind, title, body, location, url, starts_at, ends_at, sort, updated_by)
    values (
      p_trip,
      p_payload ->> 'kind',
      p_payload ->> 'title',
      p_payload ->> 'body',
      p_payload ->> 'location',
      p_payload ->> 'url',
      (p_payload ->> 'starts_at')::timestamp,
      (p_payload ->> 'ends_at')::timestamp,
      coalesce((p_payload ->> 'sort')::int, 0),
      p_actor
    );
  elsif p_action = 'update' then
    update trip_items set
      kind = case when p_payload ? 'kind' then p_payload ->> 'kind' else kind end,
      title = case when p_payload ? 'title' then p_payload ->> 'title' else title end,
      body = case when p_payload ? 'body' then p_payload ->> 'body' else body end,
      location = case when p_payload ? 'location' then p_payload ->> 'location' else location end,
      url = case when p_payload ? 'url' then p_payload ->> 'url' else url end,
      starts_at = case when p_payload ? 'starts_at' then (p_payload ->> 'starts_at')::timestamp else starts_at end,
      ends_at = case when p_payload ? 'ends_at' then (p_payload ->> 'ends_at')::timestamp else ends_at end,
      sort = case when p_payload ? 'sort' then (p_payload ->> 'sort')::int else sort end,
      updated_by = p_actor,
      updated_at = now()
    where id = p_item and trip_id = p_trip;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'That item no longer exists'; end if;
  else
    delete from trip_items where id = p_item and trip_id = p_trip;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'That item no longer exists'; end if;
  end if;
end;
$$;

-- Trip planners' edits apply at once; everyone else's become pending requests.
create or replace function submit_trip_change(
  p_trip uuid, p_target text, p_action text, p_item uuid, p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  planner boolean;
  clean jsonb;
  req uuid;
begin
  if not is_member() then
    raise exception 'members only';
  end if;
  if not exists (select 1 from trips where id = p_trip) then
    raise exception 'Trip not found.';
  end if;
  if p_target not in ('trip', 'item') or p_action not in ('create', 'update', 'delete') then
    raise exception 'Unknown change.';
  end if;
  if p_target = 'trip' and p_action <> 'update' then
    raise exception 'A trip can only be updated here.';
  end if;

  planner := is_trip_planner();
  if not planner and trip_is_past(p_trip) then
    raise exception 'This trip has happened, so it can''t be changed.';
  end if;
  if p_target = 'item' and p_action in ('update', 'delete')
     and not exists (select 1 from trip_items where id = p_item and trip_id = p_trip) then
    raise exception 'That item no longer exists';
  end if;

  clean := trip_clean_payload(p_target, p_action, p_payload);
  if p_target = 'item' and p_action = 'create' and not (clean ? 'kind' and clean ? 'title') then
    raise exception 'A new item needs a kind and a title.';
  end if;
  if p_action = 'update' and clean = '{}'::jsonb then
    raise exception 'There is nothing to change.';
  end if;

  if planner then
    perform trip_apply_change(p_trip, p_target, p_action, p_item, clean, uid);
    insert into trip_change_requests
      (trip_id, target, action, item_id, payload, status, proposed_by, reviewed_by, reviewed_at)
    values (p_trip, p_target, p_action, p_item, clean, 'approved', uid, uid, now())
    returning id into req;
    return jsonb_build_object('status', 'approved', 'request_id', req);
  end if;

  if (select count(*) from trip_change_requests where proposed_by = uid and status = 'pending') >= 25 then
    raise exception 'You have too many suggestions waiting. Withdraw some first.';
  end if;
  insert into trip_change_requests (trip_id, target, action, item_id, payload, status, proposed_by)
  values (p_trip, p_target, p_action, p_item, clean, 'pending', uid)
  returning id into req;
  return jsonb_build_object('status', 'pending', 'request_id', req);
end;
$$;

create or replace function review_trip_change(p_request uuid, p_approve boolean, p_note text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r trip_change_requests;
  note text := left(nullif(btrim(coalesce(p_note, '')), ''), 200);
begin
  if not is_trip_planner() then
    raise exception 'trip planners only';
  end if;
  select * into r from trip_change_requests where id = p_request for update;
  if not found then
    raise exception 'That suggestion was not found.';
  end if;
  if r.status <> 'pending' then
    raise exception 'That suggestion was already reviewed.';
  end if;

  if p_approve then
    if r.target = 'item' and r.action in ('update', 'delete')
       and not exists (select 1 from trip_items where id = r.item_id and trip_id = r.trip_id) then
      update trip_change_requests
      set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(),
          review_note = 'That item no longer exists'
      where id = r.id;
      return 'rejected';
    end if;
    perform trip_apply_change(r.trip_id, r.target, r.action, r.item_id, r.payload, r.proposed_by);
    update trip_change_requests
    set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), review_note = note
    where id = r.id;
    return 'approved';
  end if;

  update trip_change_requests
  set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), review_note = note
  where id = r.id;
  return 'rejected';
end;
$$;

-- Rejects pending updates and deletes whose item has since been deleted. Run when a planner opens the queue.
create or replace function sweep_trip_requests()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  if not is_trip_planner() then
    raise exception 'trip planners only';
  end if;
  update trip_change_requests r
  set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(),
      review_note = 'That item no longer exists'
  where r.status = 'pending' and r.target = 'item' and r.action in ('update', 'delete')
    and not exists (select 1 from trip_items i where i.id = r.item_id and i.trip_id = r.trip_id);
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function withdraw_trip_change(p_request uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from trip_change_requests
  where id = p_request and proposed_by = auth.uid() and status = 'pending';
$$;

create or replace function create_trip(
  p_name text, p_destination text, p_start date, p_end date, p_timezone text, p_summary text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  base text;
  candidate text;
  n int := 1;
begin
  if not is_trip_planner() then
    raise exception 'trip planners only';
  end if;
  if not exists (select 1 from pg_timezone_names where name = p_timezone) then
    raise exception 'That time zone is not recognised.';
  end if;
  base := left(trim(both '-' from regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '-', 'g')), 36);
  if base = '' then base := 'trip'; end if;
  candidate := base;
  while exists (select 1 from trips where slug = candidate) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  insert into trips (slug, name, destination, start_date, end_date, timezone, summary, created_by)
  values (candidate, p_name, nullif(btrim(p_destination), ''), p_start, p_end, p_timezone,
          nullif(btrim(p_summary), ''), auth.uid());
  return candidate;
end;
$$;

create or replace function set_trip_archived(p_trip uuid, p_archived boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_trip_planner() then
    raise exception 'trip planners only';
  end if;
  update trips set archived_at = case when p_archived then now() else null end where id = p_trip;
end;
$$;

-- Pins an idea to a day (and optional time). A midnight start means "no set time".
create or replace function pin_idea(p_idea uuid, p_starts_at timestamp, p_ends_at timestamp)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  i trip_ideas;
  t trips;
  item uuid;
begin
  if not is_trip_planner() then
    raise exception 'trip planners only';
  end if;
  select * into i from trip_ideas where id = p_idea;
  if not found then
    raise exception 'That idea was not found.';
  end if;
  select * into t from trips where id = i.trip_id;
  if p_starts_at::date not between t.start_date and t.end_date then
    raise exception 'Pick a day during the trip.';
  end if;

  select id into item from trip_items where idea_id = p_idea limit 1;
  if item is not null then
    update trip_items set starts_at = p_starts_at, ends_at = p_ends_at, updated_by = auth.uid(), updated_at = now()
    where id = item;
    return item;
  end if;
  insert into trip_items (trip_id, kind, title, body, url, starts_at, ends_at, idea_id, updated_by)
  values (i.trip_id, 'itinerary', i.title, i.note, i.url, p_starts_at, p_ends_at, p_idea, auth.uid())
  returning id into item;
  return item;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Posts and the wall
-- ---------------------------------------------------------------------------

-- Hiding a post is admin only; the column is not in anyone's UPDATE grant.
create or replace function set_post_hidden(p_post uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'admin only';
  end if;
  update posts set hidden = p_hidden where id = p_post;
end;
$$;

-- Puts a new post's cover and a caption at the top of the wall. Once per post.
create or replace function add_default_wall_pieces(p_post uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  p posts;
  m post_media;
  lo int;
  t smallint;
begin
  select * into p from posts where id = p_post;
  if not found then
    raise exception 'Post not found.';
  end if;
  if p.created_by <> auth.uid() and not is_admin() then
    raise exception 'That is not your post.';
  end if;
  if exists (select 1 from wall_pieces where post_id = p_post) then
    return 0;
  end if;

  select coalesce(min(sort), 0) into lo from wall_pieces;
  t := (((hashtext(p_post::text)::bigint % 9) + 9) % 9 - 4)::smallint;

  select * into m from post_media where post_id = p_post order by sort, created_at limit 1;
  if found then
    insert into wall_pieces (post_id, kind, media_id, size, tilt, sort, source)
    values (p_post, case when m.kind = 'video' then 'video' else 'photo' end, m.id, 'm',
            (((hashtext(m.id::text)::bigint % 9) + 9) % 9 - 4)::smallint, lo - 2, 'auto');
    insert into wall_pieces (post_id, kind, text, size, tilt, sort, source)
    values (p_post, 'caption', left(p.title, 160), 'm', t, lo - 1, 'auto');
    return 2;
  end if;

  insert into wall_pieces (post_id, kind, text, size, tilt, sort, source)
  values (p_post, 'note', left(p.title, 160), 'm', t, lo - 1, 'auto');
  return 1;
end;
$$;

-- Renumbers the wall in the given order. Each item is {"id": uuid, "tilt": optional -6..6}.
create or replace function reorder_wall(p_items jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'admin only';
  end if;
  update wall_pieces w
  set sort = o.ord::int,
      tilt = coalesce((o.item ->> 'tilt')::smallint, w.tilt)
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as o(item, ord)
  where w.id = (o.item ->> 'id')::uuid;
end;
$$;

-- Replaces every unpinned piece in one transaction. Items with an "id" are pinned pieces that
-- keep their place in the new order; the rest are new pieces.
create or replace function apply_wall_arrangement(p_items jsonb, p_source text)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  o record;
  n int := 0;
begin
  if not is_admin() then
    raise exception 'admin only';
  end if;
  if p_source not in ('claude', 'manual', 'auto') then
    raise exception 'bad source';
  end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 120 then
    raise exception 'too many pieces';
  end if;

  delete from wall_pieces where not pinned;

  for o in select item, ord from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t(item, ord) loop
    if o.item ? 'id' then
      update wall_pieces set sort = o.ord::int where id = (o.item ->> 'id')::uuid and pinned;
    else
      insert into wall_pieces (post_id, kind, media_id, text, size, tilt, sort, source)
      values (
        (o.item ->> 'post_id')::uuid,
        o.item ->> 'kind',
        nullif(o.item ->> 'media_id', '')::uuid,
        nullif(o.item ->> 'text', ''),
        coalesce(o.item ->> 'size', 'm'),
        coalesce((o.item ->> 'tilt')::smallint, 0),
        o.ord::int,
        p_source
      );
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Privileges and row-level security
-- ---------------------------------------------------------------------------

alter table posts                enable row level security;
alter table post_media           enable row level security;
alter table post_people          enable row level security;
alter table wall_pieces          enable row level security;
alter table trips                enable row level security;
alter table trip_ideas           enable row level security;
alter table trip_idea_votes      enable row level security;
alter table trip_items           enable row level security;
alter table trip_optouts         enable row level security;
alter table trip_travel          enable row level security;
alter table trip_change_requests enable row level security;

revoke all on posts, post_media, post_people, wall_pieces, trips, trip_ideas, trip_idea_votes,
  trip_items, trip_optouts, trip_travel, trip_change_requests from anon, authenticated;

-- anon may only attempt reads, and no policy lets it see a row.
grant select on posts, post_media, post_people, wall_pieces, trips, trip_ideas, trip_idea_votes,
  trip_items, trip_optouts, trip_travel, trip_change_requests to anon;

grant select on posts, post_media, post_people, wall_pieces, trips, trip_ideas, trip_idea_votes,
  trip_items, trip_optouts, trip_travel, trip_change_requests to authenticated;

-- posts: `hidden` is in no insert/update grant; admins change it with set_post_hidden().
grant insert (title, body, happened_on, location_text, place_id, plan_id, created_by) on posts to authenticated;
grant update (title, body, happened_on, location_text, place_id, plan_id, updated_at) on posts to authenticated;
grant delete on posts to authenticated;
grant insert (post_id, kind, storage_path, thumb_path, width, height, duration_s, bytes, sort) on post_media to authenticated;
grant update (sort) on post_media to authenticated;
grant delete on post_media to authenticated;
grant insert, delete on post_people to authenticated;
grant insert, update, delete on wall_pieces to authenticated;                -- admin only, by policy
grant insert (trip_id, title, note, url, created_by) on trip_ideas to authenticated;
grant update (title, note, url) on trip_ideas to authenticated;
grant delete on trip_ideas to authenticated;
grant insert, delete on trip_idea_votes to authenticated;
grant insert, delete on trip_optouts to authenticated;
grant insert, update, delete on trip_travel to authenticated;

-- posts
create policy posts_select on posts
  for select to authenticated
  using (is_member() and (not hidden or created_by = (select auth.uid()) or is_admin()));
create policy posts_insert on posts
  for insert to authenticated
  with check (is_member() and created_by = (select auth.uid()));
create policy posts_update on posts
  for update to authenticated
  using (created_by = (select auth.uid()) or is_admin())
  with check (created_by = (select auth.uid()) or is_admin());
create policy posts_delete on posts
  for delete to authenticated
  using (created_by = (select auth.uid()) or is_admin());

-- post_media and post_people follow their post's visibility; the post's author or an admin writes.
create policy post_media_select on post_media
  for select to authenticated using (exists (select 1 from posts p where p.id = post_id));
create policy post_media_insert on post_media
  for insert to authenticated
  with check (exists (select 1 from posts p where p.id = post_id and (p.created_by = (select auth.uid()) or is_admin())));
create policy post_media_update on post_media
  for update to authenticated
  using (exists (select 1 from posts p where p.id = post_id and (p.created_by = (select auth.uid()) or is_admin())))
  with check (exists (select 1 from posts p where p.id = post_id and (p.created_by = (select auth.uid()) or is_admin())));
create policy post_media_delete on post_media
  for delete to authenticated
  using (exists (select 1 from posts p where p.id = post_id and (p.created_by = (select auth.uid()) or is_admin())));

create policy post_people_select on post_people
  for select to authenticated using (exists (select 1 from posts p where p.id = post_id));
create policy post_people_insert on post_people
  for insert to authenticated
  with check (exists (select 1 from posts p where p.id = post_id and (p.created_by = (select auth.uid()) or is_admin())));
create policy post_people_delete on post_people
  for delete to authenticated
  using (exists (select 1 from posts p where p.id = post_id and (p.created_by = (select auth.uid()) or is_admin())));

-- wall_pieces: members read the pieces of posts they can see; only admins write.
create policy wall_pieces_select on wall_pieces
  for select to authenticated using (exists (select 1 from posts p where p.id = post_id));
create policy wall_pieces_insert on wall_pieces
  for insert to authenticated with check (is_admin());
create policy wall_pieces_update on wall_pieces
  for update to authenticated using (is_admin()) with check (is_admin());
create policy wall_pieces_delete on wall_pieces
  for delete to authenticated using (is_admin());

-- trips and trip_items: members read; writes only through the functions above.
create policy trips_select on trips
  for select to authenticated using (is_member());
create policy trip_items_select on trip_items
  for select to authenticated using (is_member());

-- opt-outs, travel and votes: own rows only.
create policy trip_optouts_select on trip_optouts
  for select to authenticated using (is_member());
create policy trip_optouts_insert on trip_optouts
  for insert to authenticated with check (user_id = (select auth.uid()) and is_member());
create policy trip_optouts_delete on trip_optouts
  for delete to authenticated using (user_id = (select auth.uid()));

create policy trip_travel_select on trip_travel
  for select to authenticated using (is_member());
create policy trip_travel_insert on trip_travel
  for insert to authenticated with check (user_id = (select auth.uid()) and is_member());
create policy trip_travel_update on trip_travel
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy trip_travel_delete on trip_travel
  for delete to authenticated using (user_id = (select auth.uid()));

create policy trip_idea_votes_select on trip_idea_votes
  for select to authenticated using (is_member());
create policy trip_idea_votes_insert on trip_idea_votes
  for insert to authenticated with check (user_id = (select auth.uid()) and is_member());
create policy trip_idea_votes_delete on trip_idea_votes
  for delete to authenticated using (user_id = (select auth.uid()));

-- ideas: anyone adds; the creator or a trip planner edits and removes.
create policy trip_ideas_select on trip_ideas
  for select to authenticated using (is_member());
create policy trip_ideas_insert on trip_ideas
  for insert to authenticated with check (created_by = (select auth.uid()) and is_member());
create policy trip_ideas_update on trip_ideas
  for update to authenticated
  using (created_by = (select auth.uid()) or is_trip_planner())
  with check (created_by = (select auth.uid()) or is_trip_planner());
create policy trip_ideas_delete on trip_ideas
  for delete to authenticated
  using (created_by = (select auth.uid()) or is_trip_planner());

-- requests: you see your own; trip planners see all. No direct writes.
create policy trip_change_requests_select on trip_change_requests
  for select to authenticated
  using (is_member() and (proposed_by = (select auth.uid()) or is_trip_planner()));

-- ---------------------------------------------------------------------------
-- 8. Storage: one private bucket for photos and video
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media', 'media', false, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Members read. Members upload only into their own post's folder, and only while the bucket is
-- under 900 MB (the free plan has 1 GB). The uploader or an admin deletes. Nothing is updated in place.
create policy media_read on storage.objects
  for select to authenticated
  using (bucket_id = 'media' and public.is_member());

create policy media_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and public.is_member()
    and name ~ '^posts/[0-9a-f-]{36}/[^/]+$'
    and exists (
      select 1 from public.posts p
      where p.id::text = (storage.foldername(name))[2] and p.created_by = (select auth.uid())
    )
    and (
      select coalesce(sum((o.metadata ->> 'size')::bigint), 0)
      from storage.objects o where o.bucket_id = 'media'
    ) < 943718400
  );

create policy media_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and (owner_id = (select auth.uid())::text or public.is_admin()));

-- ---------------------------------------------------------------------------
-- 9. Storage meter (admins see it in Settings)
-- ---------------------------------------------------------------------------

create view media_usage with (security_barrier = true) as
  select coalesce(sum(m.bytes), 0)::bigint as bytes
  from post_media m
  where is_member();

revoke all on media_usage from anon, authenticated;
grant select on media_usage to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Function permissions: signed-in users only, never anon
-- ---------------------------------------------------------------------------

revoke all on function is_trip_planner() from public, anon;
revoke all on function set_trip_planner(uuid, boolean) from public, anon;
revoke all on function trip_is_past(uuid) from public, anon;
revoke all on function trip_clean_payload(text, text, jsonb) from public, anon, authenticated;
revoke all on function trip_apply_change(uuid, text, text, uuid, jsonb, uuid) from public, anon, authenticated;
revoke all on function submit_trip_change(uuid, text, text, uuid, jsonb) from public, anon;
revoke all on function review_trip_change(uuid, boolean, text) from public, anon;
revoke all on function sweep_trip_requests() from public, anon;
revoke all on function withdraw_trip_change(uuid) from public, anon;
revoke all on function create_trip(text, text, date, date, text, text) from public, anon;
revoke all on function set_trip_archived(uuid, boolean) from public, anon;
revoke all on function pin_idea(uuid, timestamp, timestamp) from public, anon;
revoke all on function set_post_hidden(uuid, boolean) from public, anon;
revoke all on function add_default_wall_pieces(uuid) from public, anon;
revoke all on function reorder_wall(jsonb) from public, anon;
revoke all on function apply_wall_arrangement(jsonb, text) from public, anon;

grant execute on function is_trip_planner() to authenticated;
grant execute on function set_trip_planner(uuid, boolean) to authenticated;
grant execute on function trip_is_past(uuid) to authenticated;
grant execute on function submit_trip_change(uuid, text, text, uuid, jsonb) to authenticated;
grant execute on function review_trip_change(uuid, boolean, text) to authenticated;
grant execute on function sweep_trip_requests() to authenticated;
grant execute on function withdraw_trip_change(uuid) to authenticated;
grant execute on function create_trip(text, text, date, date, text, text) to authenticated;
grant execute on function set_trip_archived(uuid, boolean) to authenticated;
grant execute on function pin_idea(uuid, timestamp, timestamp) to authenticated;
grant execute on function set_post_hidden(uuid, boolean) to authenticated;
grant execute on function add_default_wall_pieces(uuid) to authenticated;
grant execute on function reorder_wall(jsonb) to authenticated;
grant execute on function apply_wall_arrangement(jsonb, text) to authenticated;
