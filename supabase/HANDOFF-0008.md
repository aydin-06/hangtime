# Handoff: migration 0008 (navigation, Scrapbook and Trips)

For the local agent, which has Supabase access. The build agent works in a VM with no Supabase access and has not applied or tested this against the real database.

## What the migration is

File: `supabase/migrations/0008_nav_scrapbook.sql`

It is additive. Nothing is removed or renamed, so the live app keeps working after it is applied. It is safe to run twice. **Apply it before the pull request is merged**, because merged code reads the new columns.

| Change | Detail |
| --- | --- |
| `posts.trip_id` | New nullable column referencing `trips`, set to null if the trip is deleted. Index `posts_trip_idx`. `trip_id` is added to the column-level `insert` and `update` grants on `posts` (0005 only grants named columns). The existing `posts_insert` and `posts_update` policies already limit rows to the author or an admin. |
| `trips.cover_path` | New nullable column with a check that it starts with `trips/<trip id>/`. |
| `set_trip_cover(p_trip uuid, p_path text)` | `security definer`. Trip planners only. Sets the cover, or clears it when `p_path` is null. Rejects an unknown trip and a path outside `trips/<trip id>/`. Deletes no file. Executable by `authenticated` only. |
| `suggestions` status check | Drops the existing check constraint on `status` and adds `suggestions_status_check` allowing `new, planned, done, declined, resolved`. |
| Storage, `trips/` | New insert policy `media_trip_upload`: trip planners only, path `trips/<existing trip id>/<file>`, bucket under 900 MB. `media_delete` is rebuilt: avatars stay owner-only, `trips/` is deletable by any trip planner, everything else keeps the old rule (uploader or admin). Members already read everything in the bucket through `media_read`. |
| `media_usage` view | Same column and grants. It now also adds the size of objects under `trips/`, so covers count toward the storage meter. |

## Commands

Run from the repository root. The project is already linked in `supabase/` on the owner's machine.

```bash
supabase db push --dry-run
```

```bash
supabase db push
```

The dry run must list only `0008_nav_scrapbook.sql`.

## Before applying: confirm the suggestions constraint name

```sql
select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.suggestions'::regclass and contype = 'c';
```

Expected: one row, `suggestions_status_check`, with a definition listing `new, planned, done, declined`. The migration finds the constraint by looking for `status` in the definition, so it does not rely on the name. If the query returns more than one row mentioning `status`, or the name differs, stop and tell the owner, because the migration would drop every match.

## Verification queries

Run after applying. Post each result as a comment on the pull request.

1. **New columns exist.** Expected: two rows, both `uuid`/`text` and nullable (`is_nullable = YES`).
   ```sql
   select table_name, column_name, data_type, is_nullable
   from information_schema.columns
   where table_schema = 'public'
     and ((table_name = 'posts' and column_name = 'trip_id')
       or (table_name = 'trips' and column_name = 'cover_path'));
   ```

2. **`resolved` is accepted, and an unknown status is not.** Run in a transaction and roll back. Expected: the first update succeeds, the second fails with a check violation.
   ```sql
   begin;
   update suggestions set status = 'resolved' where id = (select id from suggestions limit 1);
   update suggestions set status = 'bogus' where id = (select id from suggestions limit 1);
   rollback;
   ```
   If there are no suggestions yet, skip the update and instead confirm with
   `select pg_get_constraintdef(oid) from pg_constraint where conname = 'suggestions_status_check';`. Expected: the definition contains `'resolved'`.

3. **`set_trip_cover` refuses a non-planner.** Run as a member who is neither admin nor trip planner (set the JWT claims for that user in the SQL editor or use that member's session). Expected: error `trip planners only`.
   ```sql
   select set_trip_cover((select id from trips limit 1), null);
   ```
   Then as a trip planner or admin, in a transaction. Expected: the first call succeeds, the second fails with `cover must be stored under trips/...`, then roll back.
   ```sql
   begin;
   select set_trip_cover(t.id, 'trips/' || t.id || '/cover.jpg') from (select id from trips limit 1) t;
   select set_trip_cover(t.id, 'trips/someone-else/cover.jpg') from (select id from trips limit 1) t;
   rollback;
   ```

4. **`trips/` storage rules.** Expected results are in the last column.
   ```sql
   select policyname, cmd, roles
   from pg_policies
   where schemaname = 'storage' and tablename = 'objects'
     and policyname in ('media_read', 'media_trip_upload', 'media_delete')
   order by policyname;
   ```
   Expected: `media_delete` (DELETE), `media_read` (SELECT), `media_trip_upload` (INSERT), all for `authenticated`.

   Then check behaviour with real sessions:
   - As a plain member, uploading to `trips/<trip id>/cover.jpg` is refused; reading an existing object under `trips/` works.
   - As a trip planner, uploading to `trips/<trip id>/cover.jpg` works; uploading to `trips/<trip id>/a/b.jpg` (nested) and to `trips/<random uuid>/x.jpg` (no such trip) are refused.
   - A trip planner other than the uploader can delete that object; a plain member cannot.
   - Avatar behaviour is unchanged: a member can delete their own `avatars/<their id>/...` object, and an admin still cannot delete someone else's.
   - Post media is unchanged: the uploader or an admin can delete under `posts/`.

5. **A post author can set and change `trip_id`; another member cannot.** As a post's author, in a transaction. Expected: the update succeeds. As a different non-admin member, the same update changes 0 rows. Roll back both.
   ```sql
   begin;
   update posts set trip_id = (select id from trips limit 1) where id = (select id from posts limit 1);
   rollback;
   ```

6. **The meter still works.** Expected: one row with a `bytes` value that is at least the previous value.
   ```sql
   select bytes from media_usage;
   ```

## Undo

Run only if something goes wrong. Order matters. Copy any cover photos worth keeping first. Covers sit in the bucket under `trips/` and are not removed by this.

```sql
-- storage rules: restore the 0006 delete policy and drop the trips/ upload policy
drop policy if exists media_trip_upload on storage.objects;
drop policy if exists media_delete on storage.objects;
create policy media_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'media'
    and (
      (name like 'avatars/%' and (storage.foldername(name))[2] = (select auth.uid())::text)
      or (name not like 'avatars/%' and (owner_id = (select auth.uid())::text or public.is_admin()))
    )
  );

-- meter: back to post media only
create or replace view media_usage with (security_barrier = true) as
  select coalesce(sum(m.bytes), 0)::bigint as bytes
  from post_media m
  where is_member();

-- suggestions: back to four statuses (first move any resolved rows, e.g. to done)
update suggestions set status = 'done' where status = 'resolved';
alter table suggestions drop constraint if exists suggestions_status_check;
alter table suggestions add constraint suggestions_status_check
  check (status in ('new', 'planned', 'done', 'declined'));

-- cover function and column
drop function if exists set_trip_cover(uuid, text);
alter table trips drop constraint if exists trips_cover_path_check;
alter table trips drop column if exists cover_path;

-- post tag
revoke insert (trip_id), update (trip_id) on posts from authenticated;
drop index if exists posts_trip_idx;
alter table posts drop column if exists trip_id;
```

Dropping `posts.trip_id` loses which trips posts were tagged to. If the app code from this pull request is already live, revert or roll back the deploy first.

## Applied and verified (local agent, Nov 17, 2026)

Applied to the live database and recorded as migration `20261117100000 nav_scrapbook`. Every verification above was run as real members inside a transaction that was rolled back. One bug was found and fixed: the `trips/` upload policy checked `storage.foldername(name)` inside a subquery on `trips`, where a bare `name` is the trip's own `name` column, so trip planners were refused. It now reads `objects.name` (as the post upload rule does), and the migration file is corrected. After the fix: members are refused uploads under `trips/`; admins and non-admin trip planners can upload `trips/<existing trip>/<file>`; nested paths and unknown trips are refused; another planner can delete a cover and a plain member cannot; avatar and post media rules are unchanged; `resolved` is accepted and an unknown status is refused; a post's author can set `trip_id` and another member cannot; `set_trip_cover` refuses a non-planner and a wrong path; `media_usage` returns a row to members.
