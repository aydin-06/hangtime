-- Trip costs (who paid, who owes, settle-up) and Scrapbook reactions.
-- Additive and safe to run twice. Cost writes only go through the security definer functions below.

-- ---------------------------------------------------------------------------
-- 1. Trip costs
-- ---------------------------------------------------------------------------

alter table trips add column if not exists currency text not null default 'USD'
  check (currency ~ '^[A-Z]{3}$');

create table if not exists trip_expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  description text not null check (char_length(description) between 1 and 80),
  amount_cents integer not null check (amount_cents between 1 and 10000000),
  paid_by uuid not null references profiles on delete restrict,
  spent_on date not null,
  created_by uuid references profiles on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trip_expenses_trip_idx on trip_expenses (trip_id, spent_on);

create table if not exists trip_expense_shares (
  expense_id uuid not null references trip_expenses on delete cascade,
  user_id uuid not null references profiles on delete restrict,
  share_cents integer not null check (share_cents >= 0),
  primary key (expense_id, user_id)
);

create table if not exists trip_settlements (       -- "Jo paid Max back $42"
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  from_user uuid not null references profiles on delete restrict,
  to_user uuid not null references profiles on delete restrict,
  amount_cents integer not null check (amount_cents between 1 and 10000000),
  created_by uuid references profiles on delete set null,
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index if not exists trip_settlements_trip_idx on trip_settlements (trip_id);

alter table trip_expenses enable row level security;
alter table trip_expense_shares enable row level security;
alter table trip_settlements enable row level security;

drop policy if exists trip_expenses_select on trip_expenses;
create policy trip_expenses_select on trip_expenses
  for select to authenticated using (is_member());
drop policy if exists trip_expense_shares_select on trip_expense_shares;
create policy trip_expense_shares_select on trip_expense_shares
  for select to authenticated using (is_member());
drop policy if exists trip_settlements_select on trip_settlements;
create policy trip_settlements_select on trip_settlements
  for select to authenticated using (is_member());

-- Read only: no direct insert, update or delete for anyone signed in.
revoke all on trip_expenses, trip_expense_shares, trip_settlements from anon, authenticated;
grant select on trip_expenses, trip_expense_shares, trip_settlements to authenticated;

-- Adds or edits an expense and replaces its shares, in one transaction. A new expense: any member.
-- An existing one (p_expense not null): who added it, who paid it, an admin or a trip planner.
-- The cents that do not divide evenly go one each to the first people, sorted by user id, so the
-- shares always add up to the amount exactly.
create or replace function save_trip_expense(
  p_trip uuid,
  p_expense uuid,
  p_description text,
  p_amount_cents int,
  p_paid_by uuid,
  p_spent_on date,
  p_split uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := (select auth.uid());
  v_id uuid;
  v_desc text := btrim(coalesce(p_description, ''));
  v_ids uuid[];
  v_n int;
  v_each int;
  v_extra int;
  v_exp trip_expenses%rowtype;
begin
  if not is_member() then
    raise exception 'members only';
  end if;
  if not exists (select 1 from trips where id = p_trip and archived_at is null) then
    raise exception 'trip not found or archived';
  end if;
  if char_length(v_desc) not between 1 and 80 then
    raise exception 'describe what it was for (80 characters at most)';
  end if;
  if p_amount_cents is null or p_amount_cents not between 1 and 10000000 then
    raise exception 'amount out of range';
  end if;
  if p_spent_on is null then
    raise exception 'date required';
  end if;
  if p_paid_by is null or not exists (select 1 from profiles where id = p_paid_by) then
    raise exception 'the payer must be a member';
  end if;
  if p_split is null or coalesce(array_length(p_split, 1), 0) = 0 then
    raise exception 'split between at least one person';
  end if;
  if (select count(distinct x) from unnest(p_split) as x) <> array_length(p_split, 1) then
    raise exception 'a person appears twice in the split';
  end if;
  if exists (select 1 from unnest(p_split) as x where not exists (select 1 from profiles where id = x)) then
    raise exception 'everyone in the split must be a member';
  end if;

  select array_agg(x order by x) into v_ids from unnest(p_split) as x;
  v_n := array_length(v_ids, 1);
  v_each := p_amount_cents / v_n;
  v_extra := p_amount_cents - v_each * v_n;

  if p_expense is null then
    insert into trip_expenses (trip_id, description, amount_cents, paid_by, spent_on, created_by)
    values (p_trip, v_desc, p_amount_cents, p_paid_by, p_spent_on, v_me)
    returning id into v_id;
  else
    select * into v_exp from trip_expenses where id = p_expense and trip_id = p_trip for update;
    if not found then
      raise exception 'expense not found';
    end if;
    if not (v_exp.created_by = v_me or v_exp.paid_by = v_me or is_admin() or is_trip_planner()) then
      raise exception 'only who added it, who paid, or a planner can change this';
    end if;
    update trip_expenses
       set description = v_desc, amount_cents = p_amount_cents, paid_by = p_paid_by,
           spent_on = p_spent_on, updated_at = now()
     where id = p_expense;
    v_id := p_expense;
    delete from trip_expense_shares where expense_id = v_id;
  end if;

  insert into trip_expense_shares (expense_id, user_id, share_cents)
  select v_id, u.id, v_each + case when u.rn <= v_extra then 1 else 0 end
    from (
      select x as id, row_number() over (order by x) as rn from unnest(v_ids) as x
    ) u;

  return v_id;
end;
$$;

create or replace function delete_trip_expense(p_expense uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := (select auth.uid());
  v_exp trip_expenses%rowtype;
begin
  if not is_member() then
    raise exception 'members only';
  end if;
  select * into v_exp from trip_expenses where id = p_expense for update;
  if not found then
    raise exception 'expense not found';
  end if;
  if exists (select 1 from trips where id = v_exp.trip_id and archived_at is not null) then
    raise exception 'this trip is archived';
  end if;
  if not (v_exp.created_by = v_me or v_exp.paid_by = v_me or is_admin() or is_trip_planner()) then
    raise exception 'only who added it, who paid, or a planner can delete this';
  end if;
  delete from trip_expenses where id = p_expense;   -- the shares go with it
end;
$$;

-- "Jo paid Max back": the payer, the payee, an admin or a trip planner can record it, also after the
-- trip is archived so people can still pay back.
create or replace function record_settlement(p_trip uuid, p_from uuid, p_to uuid, p_amount_cents int)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := (select auth.uid());
  v_id uuid;
begin
  if not is_member() then
    raise exception 'members only';
  end if;
  if not exists (select 1 from trips where id = p_trip) then
    raise exception 'trip not found';
  end if;
  if p_from is null or p_to is null or p_from = p_to then
    raise exception 'pick two different people';
  end if;
  if not exists (select 1 from profiles where id = p_from) or not exists (select 1 from profiles where id = p_to) then
    raise exception 'both people must be members';
  end if;
  if p_amount_cents is null or p_amount_cents not between 1 and 10000000 then
    raise exception 'amount out of range';
  end if;
  if not (v_me = p_from or v_me = p_to or is_admin() or is_trip_planner()) then
    raise exception 'only the two people, or a planner, can record this';
  end if;
  insert into trip_settlements (trip_id, from_user, to_user, amount_cents, created_by)
  values (p_trip, p_from, p_to, p_amount_cents, v_me)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function delete_settlement(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := (select auth.uid());
  v_row trip_settlements%rowtype;
begin
  if not is_member() then
    raise exception 'members only';
  end if;
  select * into v_row from trip_settlements where id = p_id for update;
  if not found then
    raise exception 'payment not found';
  end if;
  if not (v_row.created_by = v_me or is_admin() or is_trip_planner()) then
    raise exception 'only who recorded it, or a planner, can delete this';
  end if;
  delete from trip_settlements where id = p_id;
end;
$$;

-- Admins and trip planners only, and only while the trip has no expenses.
create or replace function set_trip_currency(p_trip uuid, p_currency text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (is_admin() or is_trip_planner()) then
    raise exception 'trip planners only';
  end if;
  if p_currency is null or p_currency !~ '^[A-Z]{3}$' then
    raise exception 'currency must be a three-letter code';
  end if;
  if not exists (select 1 from trips where id = p_trip) then
    raise exception 'trip not found';
  end if;
  if exists (select 1 from trip_expenses where trip_id = p_trip) then
    raise exception 'the currency cannot change once there are expenses';
  end if;
  update trips set currency = p_currency where id = p_trip;
end;
$$;

revoke all on function save_trip_expense(uuid, uuid, text, int, uuid, date, uuid[]) from public, anon;
revoke all on function delete_trip_expense(uuid) from public, anon;
revoke all on function record_settlement(uuid, uuid, uuid, int) from public, anon;
revoke all on function delete_settlement(uuid) from public, anon;
revoke all on function set_trip_currency(uuid, text) from public, anon;
grant execute on function save_trip_expense(uuid, uuid, text, int, uuid, date, uuid[]) to authenticated;
grant execute on function delete_trip_expense(uuid) to authenticated;
grant execute on function record_settlement(uuid, uuid, uuid, int) to authenticated;
grant execute on function delete_settlement(uuid) to authenticated;
grant execute on function set_trip_currency(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Scrapbook reactions
-- ---------------------------------------------------------------------------

create table if not exists post_reactions (
  post_id uuid not null references posts on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  reaction text not null check (reaction in ('heart', 'fire', 'laugh', 'shaka', 'aww')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, reaction)
);
create index if not exists post_reactions_post_idx on post_reactions (post_id);

alter table post_reactions enable row level security;

drop policy if exists post_reactions_select on post_reactions;
create policy post_reactions_select on post_reactions
  for select to authenticated using (is_member());
drop policy if exists post_reactions_insert on post_reactions;
create policy post_reactions_insert on post_reactions
  for insert to authenticated with check (is_member() and user_id = (select auth.uid()));
drop policy if exists post_reactions_delete on post_reactions;
create policy post_reactions_delete on post_reactions
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on post_reactions from anon, authenticated;
grant select, insert, delete on post_reactions to authenticated;
