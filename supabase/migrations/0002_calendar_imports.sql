-- Hangtime 0002: calendar imports (uploaded .ics files and auto-updating calendar links).
-- Imported events become one-off rows in `conflicts` marked source = 'import'.
-- They are replaced wholesale on every refresh and removed with their calendar.
-- Hand-painted weekly blocks and hand-added conflicts are never touched.

-- ---------------------------------------------------------------------------
-- 1. Tables and columns
-- ---------------------------------------------------------------------------

create table calendar_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  kind text not null check (kind in ('file', 'feed')),
  name text not null check (char_length(name) between 1 and 60),
  -- AES-256-GCM ciphertext of the calendar link. The key lives only in the app
  -- environment, so this column is useless on its own. NULL for file uploads.
  feed_url_enc text,
  include_titles boolean not null default true,
  last_attempt_at timestamptz,
  last_synced_at timestamptz,
  last_status text not null default 'pending' check (last_status in ('pending', 'ok', 'error')),
  last_error text check (char_length(last_error) <= 200),
  failure_count int not null default 0,
  event_count int not null default 0,
  created_at timestamptz not null default now(),
  check ((kind = 'feed') = (feed_url_enc is not null))
);

create unique index calendar_imports_user_name_idx on calendar_imports (user_id, kind, name);
create index calendar_imports_due_idx on calendar_imports (last_attempt_at) where kind = 'feed';

alter table conflicts
  add column source text not null default 'manual' check (source in ('manual', 'import')),
  add column import_id uuid references calendar_imports on delete cascade,
  add constraint conflicts_import_chk check ((source = 'import') = (import_id is not null));

create index conflicts_import_idx on conflicts (import_id);

-- At most 5 calendars per member.
create or replace function calendar_imports_limit()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (select count(*) from calendar_imports where user_id = new.user_id) >= 5 then
    raise exception 'You can connect up to 5 calendars.';
  end if;
  return new;
end;
$$;

create trigger calendar_imports_limit_trg
before insert on calendar_imports
for each row execute function calendar_imports_limit();

-- ---------------------------------------------------------------------------
-- 2. Privileges and row-level security
-- ---------------------------------------------------------------------------

alter table calendar_imports enable row level security;
revoke all on calendar_imports from anon, authenticated;
grant select on calendar_imports to anon;                         -- no policy lets it see a row
grant select, insert, update, delete on calendar_imports to authenticated;

create policy calendar_imports_select_own on calendar_imports
  for select to authenticated using (user_id = (select auth.uid()));
create policy calendar_imports_insert_own on calendar_imports
  for insert to authenticated with check (user_id = (select auth.uid()) and is_member());
create policy calendar_imports_update_own on calendar_imports
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy calendar_imports_delete_own on calendar_imports
  for delete to authenticated using (user_id = (select auth.uid()));

-- The existing "conflicts_own" policy (own rows only) stays. This restrictive
-- policy is ANDed with it, so a conflict can only point at one of the caller's
-- own calendars.
create policy conflicts_import_guard on conflicts
  as restrictive for all to authenticated
  using (true)
  with check (
    import_id is null
    or exists (select 1 from calendar_imports i where i.id = import_id and i.user_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- 3. Applying an import as the signed-in member (uploads, "refresh now")
-- ---------------------------------------------------------------------------

-- Replaces every event from one calendar in a single transaction. Runs as the
-- caller, so row-level security applies.
create or replace function replace_import_events(p_import uuid, p_events jsonb)
returns int
language plpgsql
security invoker
set search_path = public
as $$
declare
  n int;
begin
  if not exists (select 1 from calendar_imports where id = p_import and user_id = auth.uid()) then
    raise exception 'calendar not found';
  end if;
  if jsonb_array_length(coalesce(p_events, '[]'::jsonb)) > 3000 then
    raise exception 'too many events';
  end if;

  delete from conflicts where import_id = p_import and user_id = auth.uid();

  insert into conflicts (user_id, starts_at, ends_at, label, source, import_id)
  select
    auth.uid(),
    (e ->> 'starts_at')::timestamptz,
    (e ->> 'ends_at')::timestamptz,
    nullif(left(btrim(e ->> 'label'), 40), ''),
    'import',
    p_import
  from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) as e
  where (e ->> 'ends_at')::timestamptz > (e ->> 'starts_at')::timestamptz;
  get diagnostics n = row_count;

  update calendar_imports
  set last_attempt_at = now(), last_synced_at = now(), last_status = 'ok',
      last_error = null, failure_count = 0, event_count = n
  where id = p_import;
  return n;
end;
$$;

-- Records a failed refresh. Existing events are kept.
create or replace function mark_import_failed(p_import uuid, p_error text)
returns void
language sql
security invoker
set search_path = public
as $$
  update calendar_imports
  set last_attempt_at = now(), last_status = 'error',
      last_error = left(coalesce(p_error, 'Sync failed'), 200), failure_count = failure_count + 1
  where id = p_import and user_id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- 4. Background refresh (cron and "someone opened the app")
-- ---------------------------------------------------------------------------
-- The server has no member session here, and the app must never hold the
-- service-role key. Instead it holds one random secret; only its SHA-256 hash
-- lives in the database. These three SECURITY DEFINER functions are the whole
-- privileged surface: list feeds that are due, store a refresh, record a failure.
-- Without the secret they all raise 'forbidden'.

create table sync_config (
  id int primary key default 1 check (id = 1),
  secret_hash text not null
);
alter table sync_config enable row level security;
revoke all on sync_config from anon, authenticated;

create or replace function sync_secret_ok(p_secret text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from sync_config
    where secret_hash = encode(sha256(convert_to(coalesce(p_secret, ''), 'utf8')), 'hex')
  );
$$;
revoke all on function sync_secret_ok(text) from public, anon, authenticated;

create or replace function sync_list_due(
  p_secret text,
  p_limit int default 25,
  p_min_age interval default '30 minutes'
)
returns table (import_id uuid, owner_id uuid, feed_url_enc text, include_titles boolean)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not sync_secret_ok(p_secret) then
    raise exception 'forbidden';
  end if;
  return query
    select i.id, i.user_id, i.feed_url_enc, i.include_titles
    from calendar_imports i
    where i.kind = 'feed'
      and i.failure_count < 5
      and (i.last_attempt_at is null or i.last_attempt_at < now() - p_min_age)
    order by i.last_attempt_at asc nulls first
    limit least(greatest(p_limit, 1), 100);
end;
$$;

create or replace function sync_apply(p_secret text, p_import uuid, p_events jsonb)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
  n int;
begin
  if not sync_secret_ok(p_secret) then
    raise exception 'forbidden';
  end if;
  select user_id into owner from calendar_imports where id = p_import;
  if owner is null then
    raise exception 'calendar not found';
  end if;
  if jsonb_array_length(coalesce(p_events, '[]'::jsonb)) > 3000 then
    raise exception 'too many events';
  end if;

  delete from conflicts where import_id = p_import;

  insert into conflicts (user_id, starts_at, ends_at, label, source, import_id)
  select
    owner,
    (e ->> 'starts_at')::timestamptz,
    (e ->> 'ends_at')::timestamptz,
    nullif(left(btrim(e ->> 'label'), 40), ''),
    'import',
    p_import
  from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) as e
  where (e ->> 'ends_at')::timestamptz > (e ->> 'starts_at')::timestamptz;
  get diagnostics n = row_count;

  update calendar_imports
  set last_attempt_at = now(), last_synced_at = now(), last_status = 'ok',
      last_error = null, failure_count = 0, event_count = n
  where id = p_import;
  return n;
end;
$$;

create or replace function sync_fail(p_secret text, p_import uuid, p_error text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not sync_secret_ok(p_secret) then
    raise exception 'forbidden';
  end if;
  update calendar_imports
  set last_attempt_at = now(), last_status = 'error',
      last_error = left(coalesce(p_error, 'Sync failed'), 200), failure_count = failure_count + 1
  where id = p_import;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Function permissions
-- ---------------------------------------------------------------------------

revoke all on function replace_import_events(uuid, jsonb) from public, anon;
revoke all on function mark_import_failed(uuid, text) from public, anon;
grant execute on function replace_import_events(uuid, jsonb) to authenticated;
grant execute on function mark_import_failed(uuid, text) to authenticated;

-- The secret is the guard, so the server calls these without a session.
revoke all on function sync_list_due(text, int, interval) from public;
revoke all on function sync_apply(text, uuid, jsonb) from public;
revoke all on function sync_fail(text, uuid, text) from public;
grant execute on function sync_list_due(text, int, interval) to anon, authenticated;
grant execute on function sync_apply(text, uuid, jsonb) to anon, authenticated;
grant execute on function sync_fail(text, uuid, text) to anon, authenticated;

revoke all on function calendar_imports_limit() from public, anon, authenticated;
