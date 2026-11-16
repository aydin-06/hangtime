-- Hangtime group calendar redesign.
-- Plan colours, homes as plan locations, profile photos, the suggestions inbox, and seven default places.
-- Safe to run twice: every statement checks before it changes anything.

-- ---------------------------------------------------------------------------
-- 1. Plan colour and homes as plan locations
-- ---------------------------------------------------------------------------

alter table plans add column if not exists color text not null default 'terracotta';
alter table plans drop constraint if exists plans_color_check;
alter table plans add constraint plans_color_check
  check (color in ('terracotta', 'blue', 'purple', 'rose', 'indigo', 'brown'));

-- A plan held at a member's home pin. The app also writes custom_location as text ("Sam's place
-- (Roble)"), so a plan still has a place or a location if the pin is later removed.
alter table plans add column if not exists home_user_id uuid references profiles on delete set null;
create index if not exists plans_home_user_idx on plans (home_user_id);

-- plans already grants insert and update on the whole table to authenticated, and the plans_insert
-- and plans_update policies limit rows to the creator (or an admin), so the creator can set both.

-- ---------------------------------------------------------------------------
-- 2. Profile photos
-- ---------------------------------------------------------------------------

alter table profiles add column if not exists avatar_path text;
alter table profiles drop constraint if exists profiles_avatar_path_check;
alter table profiles add constraint profiles_avatar_path_check
  check (avatar_path is null or avatar_path like 'avatars/' || id::text || '/%');

-- profiles_update_own already limits updates to the member's own row; this lets them write the column.
grant update (avatar_path) on profiles to authenticated;

-- Storage. Members already read everything in the private bucket (media_read), which covers
-- avatars/. They may upload only under avatars/{their own id}/, and delete only their own avatars.
-- The posts/ rules from phase 2 are not loosened: media_upload still only allows posts/.
drop policy if exists media_avatar_upload on storage.objects;
create policy media_avatar_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and public.is_member()
    and name ~ ('^avatars/' || (select auth.uid())::text || '/[^/]+$')
  );

-- Avatars: only the owner of the folder may delete (not even an admin). Everything else keeps the
-- phase 2 rule: the uploader or an admin.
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

-- ---------------------------------------------------------------------------
-- 3. Suggestions: members send ideas, admins read and answer them
-- ---------------------------------------------------------------------------

create table if not exists suggestions (
  id uuid primary key default gen_random_uuid(),
  body text not null check (char_length(body) between 5 and 1000),
  status text not null default 'new' check (status in ('new', 'planned', 'done', 'declined')),
  admin_note text check (char_length(admin_note) <= 300),
  created_by uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists suggestions_status_idx on suggestions (status, created_at desc);
create index if not exists suggestions_created_by_idx on suggestions (created_by);

alter table suggestions enable row level security;

revoke all on suggestions from anon, authenticated;
grant select, delete on suggestions to authenticated;
grant insert (body, created_by) on suggestions to authenticated;
grant update (status, admin_note, updated_at) on suggestions to authenticated;  -- admins only, by policy

drop policy if exists suggestions_select on suggestions;
create policy suggestions_select on suggestions
  for select to authenticated
  using (is_member() and (created_by = (select auth.uid()) or is_admin()));

drop policy if exists suggestions_insert on suggestions;
create policy suggestions_insert on suggestions
  for insert to authenticated
  with check (is_member() and created_by = (select auth.uid()) and status = 'new' and admin_note is null);

drop policy if exists suggestions_update on suggestions;
create policy suggestions_update on suggestions
  for update to authenticated
  using (is_admin())
  with check (is_admin());

drop policy if exists suggestions_delete on suggestions;
create policy suggestions_delete on suggestions
  for delete to authenticated
  using (is_member() and ((created_by = (select auth.uid()) and status = 'new') or is_admin()));

-- ---------------------------------------------------------------------------
-- 4. Default places, so the map isn't empty. Each is added only if no place has that name.
--    Hours use the places.hours shape: day of week (0 = Monday) to minute ranges; [] = closed;
--    null = always open. Coordinates and hours were looked up on Nov 15, 2026 and can change.
-- ---------------------------------------------------------------------------

insert into places (name, category, indoor, min_group, max_group, hours, lat, lng, created_by)
select v.name, v.category, v.indoor, 2, null, v.hours::jsonb, v.lat, v.lng, null
from (values
  ('CoHo', 'coffee', true, 37.42411, -122.17091,
    '{"0":[[480,1320]],"1":[[480,1320]],"2":[[480,1320]],"3":[[480,1320]],"4":[[480,1320]],"5":[[480,1200]],"6":[[480,1200]]}'),
  ('Coupa Cafe (Green Library)', 'coffee', false, 37.42620, -122.16700,
    '{"0":[[450,1140]],"1":[[450,1140]],"2":[[450,1140]],"3":[[450,1140]],"4":[[450,1140]],"5":[[450,1140]],"6":[[450,1140]]}'),
  ('Green Library', 'study', true, 37.42682, -122.16714, null),
  ('Law School terrace', 'outdoors', false, 37.42388, -122.16744, null),
  ('Law Library', 'study', true, 37.42410, -122.16757,
    '{"0":[[540,900]],"1":[[540,900]],"2":[[540,900]],"3":[[540,900]],"4":[],"5":[],"6":[]}'),
  ('Blue Bottle (University Ave)', 'coffee', true, 37.44893, -122.15917,
    '{"0":[[360,1020]],"1":[[360,1020]],"2":[[360,1020]],"3":[[360,1020]],"4":[[360,1020]],"5":[[360,1140]],"6":[[360,1140]]}'),
  ('The Treehouse', 'food', true, 37.42403, -122.17125,
    '{"0":[[600,1260]],"1":[[600,1260]],"2":[[600,1260]],"3":[[600,1320]],"4":[[600,1320]],"5":[[600,1260]],"6":[[600,1260]]}')
) as v(name, category, indoor, lat, lng, hours)
where not exists (select 1 from places p where p.name = v.name);
