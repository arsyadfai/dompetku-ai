-- Checkpoint B1: isolated PostgreSQL financial schema. This does not import SQLite data.
create table public.transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  type text not null check (type in ('income', 'expense')),
  amount bigint not null check (amount > 0 and amount <= 9007199254740991),
  category text not null check (category in (
    'Penjualan', 'Operasional', 'Gaji', 'Pemasaran',
    'Transportasi', 'Makanan', 'Tagihan', 'Lainnya'
  )),
  description text not null check (
    description = pg_catalog.btrim(description)
    and pg_catalog.char_length(description) between 1 and 160
  ),
  date date not null check (date between date '0001-01-01' and date '9999-12-31'),
  created_at timestamptz not null default pg_catalog.now(),
  constraint transactions_id_safe check (id > 0 and id <= 9007199254740991)
);

create index transactions_user_date_id_idx on public.transactions (user_id, date, id);

create table public.monthly_budgets (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  category text not null check (category in (
    'Penjualan', 'Operasional', 'Gaji', 'Pemasaran',
    'Transportasi', 'Makanan', 'Tagihan', 'Lainnya'
  )),
  amount bigint not null check (amount > 0 and amount <= 9007199254740991),
  month text not null check (
    month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
    and pg_catalog.substring(month, 1, 4)::integer between 1 and 9999
  ),
  created_at timestamptz not null default pg_catalog.now(),
  constraint monthly_budgets_user_category_month_key unique (user_id, category, month),
  constraint monthly_budgets_id_safe check (id > 0 and id <= 9007199254740991)
);

create index monthly_budgets_user_month_category_idx
  on public.monthly_budgets (user_id, month, category);

create table public.savings_goals (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  name text not null check (
    name = pg_catalog.btrim(name)
    and pg_catalog.char_length(name) between 1 and 80
  ),
  target_amount bigint not null check (target_amount > 0 and target_amount <= 9007199254740991),
  target_date date not null check (target_date between date '0001-01-01' and date '9999-12-31'),
  created_at timestamptz not null default pg_catalog.now(),
  constraint savings_goals_user_id_id_key unique (user_id, id),
  constraint savings_goals_id_safe check (id > 0 and id <= 9007199254740991)
);

create index savings_goals_user_target_date_id_idx
  on public.savings_goals (user_id, target_date, id);

create table public.savings_contributions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  goal_id bigint not null check (goal_id > 0 and goal_id <= 9007199254740991),
  amount bigint not null check (amount > 0 and amount <= 9007199254740991),
  date date not null check (date between date '0001-01-01' and date '9999-12-31'),
  note text not null default '' check (
    note = pg_catalog.btrim(note) and pg_catalog.char_length(note) <= 120
  ),
  created_at timestamptz not null default pg_catalog.now(),
  constraint savings_contributions_owner_goal_fk
    foreign key (user_id, goal_id)
    references public.savings_goals (user_id, id)
    on delete cascade,
  constraint savings_contributions_id_safe check (id > 0 and id <= 9007199254740991)
);

create index savings_contributions_user_goal_date_id_idx
  on public.savings_contributions (user_id, goal_id, date, id);

-- Writes use the application's calendar: a date is future only after the Jakarta
-- calendar day changes. Goal target dates intentionally have no such restriction.
create or replace function private.validate_financial_write_date()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.date > (pg_catalog.statement_timestamp() at time zone 'Asia/Jakarta')::date then
    raise exception using errcode = '22008', message = 'financial_date_in_future';
  end if;
  return new;
end;
$$;

create trigger transactions_validate_wib_date
  before insert or update of date on public.transactions
  for each row execute function private.validate_financial_write_date();
create trigger savings_contributions_validate_wib_date
  before insert or update of date on public.savings_contributions
  for each row execute function private.validate_financial_write_date();

create or replace function private.prevent_financial_owner_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception using errcode = '42501', message = 'financial_owner_immutable';
  end if;
  if tg_table_name = 'savings_contributions' then
    if new.goal_id is distinct from old.goal_id then
      raise exception using errcode = '42501', message = 'contribution_goal_immutable';
    end if;
  end if;
  return new;
end;
$$;

create trigger transactions_owner_immutable
  before update on public.transactions
  for each row execute function private.prevent_financial_owner_change();
create trigger monthly_budgets_owner_immutable
  before update on public.monthly_budgets
  for each row execute function private.prevent_financial_owner_change();
create trigger savings_goals_owner_immutable
  before update on public.savings_goals
  for each row execute function private.prevent_financial_owner_change();
create trigger savings_contributions_owner_goal_immutable
  before update on public.savings_contributions
  for each row execute function private.prevent_financial_owner_change();

-- Statement-end constraint triggers see the complete result of multi-row writes.
-- They serialize by owner/goal, then re-read the final exact NUMERIC aggregate.
-- READ COMMITTED gives the post-lock recheck a fresh snapshot; other isolation
-- levels fail closed below.
create or replace function private.guard_transaction_aggregate()
returns trigger
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_owner uuid;
  v_type text;
  v_total numeric;
begin
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception using errcode = '25000', message = 'aggregate_guard_requires_read_committed';
  end if;

  if tg_op = 'DELETE' then
    v_owner := old.user_id;
    v_type := old.type;
  else
    v_owner := new.user_id;
    v_type := new.type;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('pundira:transactions:' || v_owner::text, 0)
  );

  select coalesce(pg_catalog.sum(t.amount::numeric), 0)
    into v_total
    from public.transactions as t
    where t.user_id = v_owner
      and t.type = v_type;

  if v_total > 9007199254740991 then
    raise exception using errcode = '22003', message = 'transaction_aggregate_exceeds_safe_integer';
  end if;
  return null;
end;
$$;

create constraint trigger transactions_aggregate_guard
  after insert or update or delete on public.transactions
  deferrable initially immediate
  for each row execute function private.guard_transaction_aggregate();

create or replace function private.guard_contribution_aggregate()
returns trigger
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_owner uuid;
  v_goal_id bigint;
  v_total numeric;
begin
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception using errcode = '25000', message = 'aggregate_guard_requires_read_committed';
  end if;

  if tg_op = 'DELETE' then
    v_owner := old.user_id;
    v_goal_id := old.goal_id;
  else
    v_owner := new.user_id;
    v_goal_id := new.goal_id;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'pundira:contributions:' || v_owner::text || ':' || v_goal_id::text,
      0
    )
  );

  select coalesce(pg_catalog.sum(c.amount::numeric), 0)
    into v_total
    from public.savings_contributions as c
    where c.user_id = v_owner
      and c.goal_id = v_goal_id;

  if v_total > 9007199254740991 then
    raise exception using errcode = '22003', message = 'contribution_aggregate_exceeds_safe_integer';
  end if;
  return null;
end;
$$;

create constraint trigger savings_contributions_aggregate_guard
  after insert or update or delete on public.savings_contributions
  deferrable initially immediate
  for each row execute function private.guard_contribution_aggregate();

alter table public.transactions enable row level security;
alter table public.transactions force row level security;
alter table public.monthly_budgets enable row level security;
alter table public.monthly_budgets force row level security;
alter table public.savings_goals enable row level security;
alter table public.savings_goals force row level security;
alter table public.savings_contributions enable row level security;
alter table public.savings_contributions force row level security;

revoke all on table public.transactions, public.monthly_budgets,
  public.savings_goals, public.savings_contributions from public, anon, authenticated;
grant select, delete on table public.transactions, public.monthly_budgets,
  public.savings_goals, public.savings_contributions to authenticated;
grant insert (type, amount, category, description, date),
  update (type, amount, category, description, date)
  on public.transactions to authenticated;
grant insert (category, amount, month), update (category, amount, month)
  on public.monthly_budgets to authenticated;
grant insert (name, target_amount, target_date),
  update (name, target_amount, target_date)
  on public.savings_goals to authenticated;
grant insert (goal_id, amount, date, note),
  update (amount, date, note)
  on public.savings_contributions to authenticated;

create policy transactions_select_active_owner on public.transactions
  for select to authenticated using (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );
create policy transactions_insert_active_owner on public.transactions
  for insert to authenticated with check (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );
create policy transactions_update_active_owner on public.transactions
  for update to authenticated using (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  ) with check (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );
create policy transactions_delete_active_owner on public.transactions
  for delete to authenticated using (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );

create policy budgets_select_active_owner on public.monthly_budgets
  for select to authenticated using (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );
create policy budgets_insert_active_owner on public.monthly_budgets
  for insert to authenticated with check (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );
create policy budgets_update_active_owner on public.monthly_budgets
  for update to authenticated using (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  ) with check (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );
create policy budgets_delete_active_owner on public.monthly_budgets
  for delete to authenticated using (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );

create policy goals_select_active_owner on public.savings_goals
  for select to authenticated using (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );
create policy goals_insert_active_owner on public.savings_goals
  for insert to authenticated with check (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );
create policy goals_update_active_owner on public.savings_goals
  for update to authenticated using (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  ) with check (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );
create policy goals_delete_active_owner on public.savings_goals
  for delete to authenticated using (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );

create policy contributions_select_active_owner on public.savings_contributions
  for select to authenticated using (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );
create policy contributions_insert_active_owner on public.savings_contributions
  for insert to authenticated with check (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );
create policy contributions_update_active_owner on public.savings_contributions
  for update to authenticated using (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  ) with check (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );
create policy contributions_delete_active_owner on public.savings_contributions
  for delete to authenticated using (
    user_id = (select auth.uid()) and (select private.auth_poc_session_is_active())
  );

revoke all on function private.validate_financial_write_date() from public, anon, authenticated;
revoke all on function private.prevent_financial_owner_change() from public, anon, authenticated;
revoke all on function private.guard_transaction_aggregate() from public, anon, authenticated;
revoke all on function private.guard_contribution_aggregate() from public, anon, authenticated;
