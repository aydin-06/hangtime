-- Hangtime navigation, Scrapbook and Trips build.
-- Posts can be tagged to a trip, trips get a cover photo, and suggestions get a "resolved" status.
-- Additive: nothing is removed or renamed, so the live app keeps working once this is applied.
-- Safe to run twice: every statement checks before it changes anything.

-- ---------------------------------------------------------------------------
-- 1. Link a post to a trip, so a trip's adventures can be found in the Scrapbook
-- ---------------------------------------------------------------------------

alter table posts add column if not exists trip_id uuid references trips on delete set null;
create index if not exists posts_trip_idx on posts (trip_id);

-- posts only grants insert and update on named columns (see 0005), so the new column needs its own
-- grant. The existing posts_insert and posts_update policies already limit rows to the author (or an
-- admin), so the author can set and change trip_id and nobody else can.
grant insert (trip_id) on posts to authenticated;
grant update (trip_id) on posts to authenticated;

-- ---------------------------------------------------------------------------
-- 2. A cover photo for each trip
-- ---------------------------------------------------------------------------

alter table trips add column if not exists cover_path text;
alter table trips drop constraint if exists trips_cover_path_check;
alter table trips add constraint trips_cover_path_check
  check (cover_path is null or cover_path like 'trips/' || id::text || '/%');

-- Trips have no direct writes (no insert or update grant), so covers are set through this function.
-- Trip planners only. Passing null clears the cover; it deletes no file, the app removes old objects.
create or replace function set_trip_cover(p_trip uuid, p_path text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_trip_planner() then
    raise exception 'trip planners only';
  end if;
  if not exists (select 1 from trips where id = p_trip) then
    raise exception 'trip not found';
  end if;
  if p_path is not null and p_path not like 'trips/' || p_trip::text || '/%' then
    raise exception 'cover must be stored under trips/%', p_trip;
  end if;
  update trips set cover_path = p_path where id = p_trip;
end;
$$;

revoke all on function set_trip_cover(uuid, text) from public, anon;
grant execute on function set_trip_cover(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. A fifth suggestion status for the "Resolved" button
-- ---------------------------------------------------------------------------

-- 0006 declared the status check inline, so Postgres named it. Drop whichever check constraint on
-- suggestions mentions status (normally suggestions_status_check) and add the widened one by name.
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.suggestions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%status%'
  loop
    execute format('alter table public.suggestions drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table suggestions add constraint suggestions_status_check
  check (status in ('new', 'planned', 'done', 'declined', 'resolved'));

-- The existing grants and policies already cover it: admins update status and admin_note, members
-- insert only with status 'new'.

-- ---------------------------------------------------------------------------
-- 4. Storage for trip covers, in the private media bucket
-- ---------------------------------------------------------------------------

-- Members already read everything in the bucket (media_read), which covers trips/. Only trip planners
-- may upload under trips/{trip id}/, for a trip that exists, and only while the bucket is under 900 MB,
-- the same cap media_upload applies to posts. The posts/ and avatars/ rules are not loosened.
drop policy if exists media_trip_upload on storage.objects;
create policy media_trip_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and public.is_trip_planner()
    and name ~ '^trips/[0-9a-f-]{36}/[^/]+$'
    and exists (
      select 1 from public.trips t
      -- objects.name, not name: inside this subquery a bare name means the trip's name column
      where t.id::text = (storage.foldername(objects.name))[2]
    )
    and (
      select coalesce(sum((o.metadata ->> 'size')::bigint), 0)
      from storage.objects o where o.bucket_id = 'media'
    ) < 943718400
  );

-- Deletes: avatars stay owner-only (not even an admin), trips/ is for any trip planner (covers are
-- replaced by whichever planner changes them, not only the one who uploaded), and everything else keeps
-- the earlier rule: the uploader or an admin.
drop policy if exists media_delete on storage.objects;
create policy media_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'media'
    and (
      (name like 'avatars/%' and (storage.foldername(name))[2] = (select auth.uid())::text)
      or (name like 'trips/%' and public.is_trip_planner())
      or (
        name not like 'avatars/%' and name not like 'trips/%'
        and (owner_id = (select auth.uid())::text or public.is_admin())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 5. Storage meter: trip covers count too
-- ---------------------------------------------------------------------------

-- Same column, same type, same grants; it now adds the size of every object under trips/.
create or replace view media_usage with (security_barrier = true) as
  select (
    coalesce((select sum(m.bytes) from post_media m), 0)
    + coalesce((select sum((o.metadata ->> 'size')::bigint)
                from storage.objects o
                where o.bucket_id = 'media' and o.name like 'trips/%'), 0)
  )::bigint as bytes
  where is_member();
