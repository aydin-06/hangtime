-- Suggestions: remember when an admin has looked at a New one, so the "New" tag and the notification dot clear.
-- Additive and nullable: existing rows start unseen. Admins may set it (the update policy is admins only).

alter table suggestions add column if not exists seen_at timestamptz;

grant update (status, admin_note, updated_at, seen_at) on suggestions to authenticated;  -- admins only, by policy
