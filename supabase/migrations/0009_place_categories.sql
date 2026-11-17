-- Hangtime screenshot import, map photos and place picker build: a place can belong to several
-- categories. `places.category` stays as the main category (it sets the map icon) and `categories`
-- lists them all, main first.
-- Additive and safe to run twice: the live app keeps working before the new code ships.

alter table places add column if not exists categories text[];

-- Existing places get a one-item list from their current category.
update places set categories = array[category] where categories is null;

-- Keep the two columns in step whichever one the code writes, including code still running the old
-- version (which only knows `category`). BEFORE triggers run ahead of NOT NULL and CHECK, so an old
-- insert that leaves `categories` empty still passes.
create or replace function places_sync_categories()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  cleaned text[];
begin
  if tg_op = 'INSERT' then
    if new.categories is null or cardinality(new.categories) = 0 then
      new.categories := array[new.category];
    end if;
  else
    -- UPDATE: whichever column changed decides. If both changed, the list wins.
    if new.categories is distinct from old.categories and new.categories is not null and cardinality(new.categories) > 0 then
      null; -- the list was written; the main category is set from it below
    elsif new.category is distinct from old.category then
      -- Only the main category was written (old code): make it first and keep the rest.
      new.categories := array[new.category] || array_remove(coalesce(new.categories, '{}'::text[]), new.category);
    elsif new.categories is null or cardinality(new.categories) = 0 then
      new.categories := array[new.category];
    end if;
  end if;

  -- Drop repeats, keeping the order chosen, then make the main category the first.
  select array_agg(c order by ord) into cleaned
  from (
    select distinct on (c) c, ord
    from unnest(new.categories) with ordinality as t(c, ord)
    order by c, ord
  ) s;
  new.categories := cleaned;
  new.category := new.categories[1];
  return new;
end;
$$;

drop trigger if exists places_sync_categories on places;
create trigger places_sync_categories
  before insert or update on places
  for each row execute function places_sync_categories();

alter table places alter column categories set not null;

alter table places drop constraint if exists places_categories_check;
alter table places add constraint places_categories_check
  check (
    cardinality(categories) between 1 and 8
    and categories <@ array['food', 'coffee', 'study', 'outdoors', 'sports', 'games', 'late_night', 'other']::text[]
  );

-- places grants insert and update on named columns only (see 0001), so the new column needs its own.
-- The existing places_insert and places_update policies already limit rows to the creator (or an admin).
grant insert (categories) on places to authenticated;
grant update (categories) on places to authenticated;
