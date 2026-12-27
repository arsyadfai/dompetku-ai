begin;
select plan(49);

create temporary table b1_test_ids (
  user_a uuid,
  user_b uuid,
  session_a uuid,
  session_b uuid,
  goal_b bigint
) on commit drop;
insert into b1_test_ids (user_a, user_b, session_a, session_b) values (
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
  '42501', null, 'user B cannot forge user A ownership');
with changed as (
  update public.transactions set description = 'forged update'
  where user_id = 'b1000000-0000-4000-8000-000000000001' returning id
)
select is((select count(*) from changed), 0::bigint, 'user B cannot update user A rows');
with removed as (
  delete from public.transactions
  where user_id = 'b1000000-0000-4000-8000-000000000001' returning id
)
select is((select count(*) from removed), 0::bigint, 'user B cannot delete user A rows');
select lives_ok($$insert into public.savings_goals(name, target_amount, target_date)
  values ('B target', 10, current_date)$$, 'user B can create an owned goal');
reset role;
update b1_test_ids set goal_b = (
  select id from public.savings_goals
  where user_id = 'b1000000-0000-4000-8000-000000000002' and name = 'B target'
);
select set_config('request.jwt.claims', pg_catalog.json_build_object(
  'sub', user_a::text, 'role', 'authenticated', 'session_id', session_a::text
)::text, true) from b1_test_ids;
set local role authenticated;
select throws_ok($$insert into public.savings_contributions(goal_id, amount, date)
  values ((select goal_b from b1_test_ids), 1, current_date)$$,
  '23503', null, 'composite foreign key rejects cross-user goal contribution');

select lives_ok($$insert into public.savings_goals(name, target_amount, target_date)
  values ('A target', 10, current_date - 1)$$,
  'late target date remains valid business data');
select lives_ok($$insert into public.savings_contributions(goal_id, amount, date, note)
  values ((select id from public.savings_goals where name = 'A target'), 20, current_date, 'overfund')$$,
  'contribution may exceed target and remains a separate allocation');
select is((select count(*) from public.savings_contributions), 1::bigint, 'user A sees its contribution');
select lives_ok($$delete from public.savings_goals where name = 'A target'$$, 'owner can delete goal');
select is((select count(*) from public.savings_contributions where note = 'overfund'), 0::bigint,
  'goal deletion cascades to its contribution');

select lives_ok($$insert into public.savings_goals(name, target_amount, target_date)
  values ('A precision target', 1, date '0001-01-01')$$, 'minimum supported target date is accepted');
select lives_ok($$insert into public.savings_goals(name, target_amount, target_date)
  values ('A maximum target date', 1, date '9999-12-31')$$, 'maximum supported target date is accepted');
select throws_ok($$insert into public.savings_goals(name, target_amount, target_date)
  values ('infinite target date', 1, date 'infinity')$$,
  '23514', null, 'infinite target date is rejected');
select throws_ok($$insert into public.savings_goals(name, target_amount, target_date)
  values ('negative infinite target date', 1, date '-infinity')$$,
  '23514', null, 'negative infinite target date is rejected');
select throws_ok($$insert into public.savings_goals(name, target_amount, target_date)
  values ('BC target date', 1, date '0001-01-01 BC')$$,
  '23514', null, 'BC target date is rejected');
select lives_ok($$insert into public.savings_contributions(goal_id, amount, date)
  values ((select id from public.savings_goals where name = 'A precision target'), 9007199254740991, current_date)$$,
  'single safe-integer contribution is accepted');
select throws_ok($$insert into public.savings_contributions(goal_id, amount, date)
  values ((select id from public.savings_goals where name = 'A precision target'), 1, current_date)$$,
  '22003', null, 'contribution aggregate above safe integer is rejected');
select throws_ok($$insert into public.savings_contributions(goal_id, amount, date)
  values ((select id from public.savings_goals where name = 'A maximum target date'), 1, date 'infinity')$$,
  '22008', null, 'infinite contribution date is rejected');
select throws_ok($$insert into public.savings_contributions(goal_id, amount, date)
  values ((select id from public.savings_goals where name = 'A maximum target date'), 1, date '-infinity')$$,
  '23514', null, 'negative infinite contribution date is rejected');
select throws_ok($$insert into public.savings_contributions(goal_id, amount, date)
  values ((select id from public.savings_goals where name = 'A maximum target date'), 1, date '0001-01-01 BC')$$,
  '23514', null, 'BC contribution date is rejected');

select throws_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('income', 1, 'Makanan', 'future',
    (pg_catalog.statement_timestamp() at time zone 'Asia/Jakarta')::date + 1)$$,
  '22008', null, 'future transaction date is rejected using Jakarta date');
select throws_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('income', 1, 'Makanan', 'infinity', date 'infinity')$$,
  '22008', null, 'infinite transaction date is rejected');
select throws_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('income', 1, 'Makanan', 'negative infinity', date '-infinity')$$,
  '23514', null, 'negative infinite transaction date is rejected');
select throws_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('income', 1, 'Makanan', 'BC', date '0001-01-01 BC')$$,
  '23514', null, 'BC transaction date is rejected');
select lives_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('income', 1, 'Lainnya', 'minimum date', date '0001-01-01')$$,
  'minimum supported transaction date is accepted');

select lives_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('expense', 9007199254740991, 'Makanan', 'safe boundary', current_date)$$,
  'single safe-integer transaction is accepted');
select throws_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('expense', 1, 'Makanan', 'aggregate overflow', current_date)$$,
  '22003', null, 'transaction aggregate above safe integer is rejected');
select throws_ok($$insert into public.transactions(type, amount, category, description, date) values
  ('income', 4503599627370496, 'Lainnya', 'multi row a', current_date),
  ('income', 4503599627370496, 'Lainnya', 'multi row b', current_date)$$,
  '22003', null, 'multi-row transaction insert cannot cross aggregate limit');

select lives_ok($$delete from public.transactions where description = 'safe boundary'$$,
  'owner can remove safe-boundary transaction before multi-row update test');
select lives_ok($$insert into public.transactions(type, amount, category, description, date) values
  ('expense', 10, 'Makanan', 'multi update a', current_date),
  ('expense', 20, 'Makanan', 'multi update b', current_date)$$,
  'multi-row update fixtures are created');
select throws_ok($$update public.transactions set amount = 4503599627370496
  where description in ('multi update a', 'multi update b')$$,
  '22003', null, 'multi-row transaction update cannot cross aggregate limit');
select is((select sum(amount) from public.transactions where description in ('multi update a', 'multi update b')),
  30::numeric, 'failed multi-row update leaves original amounts intact');
select lives_ok($$delete from public.transactions where description in ('multi update a', 'multi update b')$$,
  'multi-row update fixtures can be cleaned up');

select throws_ok($$update public.transactions set user_id = 'b1000000-0000-4000-8000-000000000002'
  where description = 'B1 income'$$, '42501', null, 'client update cannot change owner');
select throws_ok($$update public.savings_contributions set goal_id = (select goal_b from b1_test_ids)
  where date = current_date$$, '42501', null, 'client update cannot move contribution goal');

select ok(not pg_catalog.has_table_privilege('anon', 'public.transactions', 'select'), 'anon has no transaction SELECT grant');
select ok(not pg_catalog.has_table_privilege('anon', 'public.transactions', 'insert'), 'anon has no transaction INSERT grant');
select ok(not pg_catalog.has_table_privilege('anon', 'public.monthly_budgets', 'select'), 'anon has no budget SELECT grant');
select ok(not pg_catalog.has_table_privilege('anon', 'public.monthly_budgets', 'insert'), 'anon has no budget INSERT grant');
select ok(not pg_catalog.has_table_privilege('anon', 'public.savings_goals', 'select'), 'anon has no goal SELECT grant');
select ok(not pg_catalog.has_table_privilege('anon', 'public.savings_goals', 'insert'), 'anon has no goal INSERT grant');
select ok(not pg_catalog.has_table_privilege('anon', 'public.savings_contributions', 'select'), 'anon has no contribution SELECT grant');
select ok(not pg_catalog.has_table_privilege('anon', 'public.savings_contributions', 'insert'), 'anon has no contribution INSERT grant');

reset role;
delete from auth.sessions where id = 'b1000000-0000-4000-8000-000000000011';
select set_config('request.jwt.claims', pg_catalog.json_build_object(
  'sub', 'b1000000-0000-4000-8000-000000000001',
  'role', 'authenticated',
  'session_id', 'b1000000-0000-4000-8000-000000000011'
)::text, true);
set local role authenticated;
select is((select count(*) from public.transactions), 0::bigint, 'revoked session cannot read owned transactions');
select throws_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('income', 1, 'Gaji', 'revoked session', current_date)$$,
  '42501', null, 'revoked session cannot write transactions');

select * from finish();
rollback;
