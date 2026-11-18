-- Onboarding, new places from confirmed plans, and the hang counts behind the map stars.
-- Additive and safe to run twice, so the live app keeps working before the new code ships.

-- Onboarding: when a member finished (or skipped through) the welcome steps.
alter table profiles add column if not exists onboarded_at timestamptz;
-- Everyone who joined before this build counts as onboarded. (Runs once: a member who joins later has
-- onboarded_at null until they reach the last welcome screen.)
update profiles set onboarded_at = created_at where onboarded_at is null;
-- profiles_update_own already limits updates to the member's own row; this lets them write the column.
grant update (onboarded_at) on profiles to authenticated;

-- New places from confirmed plans: set when the creator adds the place or says "Don't add it",
-- so the card never shows again for that plan. plans already grants update on the whole table to
-- authenticated and plans_update limits rows to the creator (or an admin), so no new grant is needed.
alter table plans add column if not exists place_prompt_done_at timestamptz;

-- Hang counts for the map stars (confirmed plans with a place, and posts with a place).
create index if not exists plans_place_ends_idx on plans (place_id, ends_at) where status = 'confirmed';
create index if not exists posts_place_happened_idx on posts (place_id, happened_on) where place_id is not null;
