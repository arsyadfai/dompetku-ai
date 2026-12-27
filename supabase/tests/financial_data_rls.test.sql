begin;
select plan(23);

create temporary table b1_test_ids (user_a uuid, user_b uuid, session_a uuid, session_b uuid) on commit drop;
insert into b1_test_ids values (
  'b1000000-0000-4000-8000-000000000001',
  'b1000000-0000-4000-8000-000000000002',
  'b1000000-0000-4000-8000-000000000011',
  'b1000000-0000-4000-8000-000000000012'
);
grant select on b1_test_ids to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
select user_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'b1-a@example.invalid', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()
from b1_test_ids;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
select user_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'b1-b@example.invalid', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()
from b1_test_ids;
insert into auth.sessions (id, user_id)
select session_a, user_a from b1_test_ids;
insert into auth.sessions (id, user_id)
select session_b, user_b from b1_test_ids;

select set_config('request.jwt.claims', pg_catalog.json_build_object(
  'sub', user_a::text, 'role', 'authenticated', 'session_id', session_a::text
)::text, true) from b1_test_ids;
set local role authenticated;

select lives_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('income', 100, 'Gaji', 'B1 income', (pg_catalog.statement_timestamp() at time zone 'Asia/Jakarta')::date)$$,
  'active user A can insert an owned transaction');
select is((select count(*) from public.transactions), 1::bigint, 'user A sees its transaction');
select is((select user_id from public.transactions limit 1),
  'b1000000-0000-4000-8000-000000000001'::uuid, 'owner defaults to verified auth.uid');

select set_config('request.jwt.claims', pg_catalog.json_build_object(
  'sub', user_b::text, 'role', 'authenticated', 'session_id', session_b::text
)::text, true) from b1_test_ids;
select is((select count(*) from public.transactions), 0::bigint, 'user B cannot read user A transaction');
select throws_ok($$insert into public.transactions(user_id, type, amount, category, description, date)
  values ('b1000000-0000-4000-8000-000000000001', 'income', 1, 'Gaji', 'forged owner', current_date)$$,
  '42501', 'user B cannot forge user A ownership');
select is((with changed as (
  update public.transactions set description = 'forged update'
  where user_id = 'b1000000-0000-4000-8000-000000000001' returning id
) select count(*) from changed), 0::bigint, 'user B cannot update user A rows');

select lives_ok($$insert into public.savings_goals(id, user_id, name, target_amount, target_date)
  values (9000, 'b1000000-0000-4000-8000-000000000002', 'B target', 10, current_date)$$,
  'user B can create its own goal');
select set_config('request.jwt.claims', pg_catalog.json_build_object(
  'sub', user_a::text, 'role', 'authenticated', 'session_id', session_a::text
)::text, true) from b1_test_ids;
select throws_ok($$insert into public.savings_contributions(goal_id, amount, date)
  values (9000, 1, current_date)$$,
  '23503', 'composite foreign key rejects cross-user goal contribution');

select lives_ok($$insert into public.savings_goals(name, target_amount, target_date)
  values ('A target', 10, current_date - 1)$$,
  'late target date is retained as valid business data');
select lives_ok($$insert into public.savings_contributions(goal_id, amount, date, note)
  values ((select id from public.savings_goals where name = 'A target'), 20, current_date, 'overfund')$$,
  'contribution may exceed target and remains a separate allocation');
select is((select count(*) from public.savings_contributions), 1::bigint, 'user A sees its contribution');
select lives_ok($$insert into public.savings_goals(name, target_amount, target_date)
  values ('A precision target', 1, current_date)$$, 'a separate target can isolate its contribution aggregate');
select lives_ok($$insert into public.savings_contributions(goal_id, amount, date)
  values ((select id from public.savings_goals where name = 'A precision target'), 9007199254740991, current_date)$$,
  'single safe-integer contribution is accepted');
select throws_ok($$insert into public.savings_contributions(goal_id, amount, date)
  values ((select id from public.savings_goals where name = 'A precision target'), 1, current_date)$$,
  '22003', 'contribution aggregate above safe integer is rejected');

select throws_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('expense', 1, 'Makanan', 'future',
    (pg_catalog.statement_timestamp() at time zone 'Asia/Jakarta')::date + 1)$$,
  '22008', 'future transaction date is rejected using Jakarta date');
select lives_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('expense', 9007199254740991, 'Makanan', 'safe boundary', current_date)$$,
  'single safe-integer transaction is accepted');
select throws_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('expense', 1, 'Makanan', 'aggregate overflow', current_date)$$,
  '22003', 'transaction aggregate above safe integer is rejected');
select throws_ok($$update public.transactions set user_id = 'b1000000-0000-4000-8000-000000000002'
  where type = 'income'$$, '42501', 'owner is immutable on update');
select throws_ok($$update public.savings_contributions set goal_id = 999999
  where note = 'overfund'$$, '42501', 'contribution goal relationship is immutable');

select ok(not pg_catalog.has_table_privilege('anon', 'public.transactions', 'select'), 'anon has no transaction SELECT grant');
select ok(not pg_catalog.has_table_privilege('anon', 'public.transactions', 'insert'), 'anon has no transaction INSERT grant');
select ok(not pg_catalog.has_table_privilege('anon', 'public.monthly_budgets', 'select'), 'anon has no budget SELECT grant');
select ok(not pg_catalog.has_table_privilege('anon', 'public.savings_goals', 'select'), 'anon has no goal SELECT grant');

select * from finish();
rollback;
