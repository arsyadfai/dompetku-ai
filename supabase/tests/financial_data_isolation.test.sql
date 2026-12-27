begin;
set transaction isolation level repeatable read;
select plan(3);

create temporary table b1_isolation_ids (user_id uuid, session_id uuid, goal_id bigint) on commit drop;
insert into b1_isolation_ids (user_id, session_id) values (
  'b1000000-0000-4000-8000-000000000101',
  'b1000000-0000-4000-8000-000000000111'
);
grant select, update on b1_isolation_ids to authenticated;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
select user_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'b1-isolation@example.invalid', '', pg_catalog.now(), pg_catalog.now(), pg_catalog.now()
from b1_isolation_ids;
insert into auth.sessions (id, user_id) select session_id, user_id from b1_isolation_ids;

select set_config('request.jwt.claims', pg_catalog.json_build_object(
  'sub', user_id::text, 'role', 'authenticated', 'session_id', session_id::text
)::text, true) from b1_isolation_ids;
set local role authenticated;
select lives_ok($$insert into public.savings_goals(name, target_amount, target_date)
  values ('isolation test goal', 1, current_date)$$, 'goal fixture is valid under repeatable read');
reset role;
update b1_isolation_ids set goal_id = (
  select id from public.savings_goals where name = 'isolation test goal'
);
select set_config('request.jwt.claims', pg_catalog.json_build_object(
  'sub', user_id::text, 'role', 'authenticated', 'session_id', session_id::text
)::text, true) from b1_isolation_ids;
set local role authenticated;

select throws_ok($$insert into public.transactions(type, amount, category, description, date)
  values ('income', 1, 'Lainnya', 'unsupported isolation', current_date)$$,
  '25000', null, 'transaction aggregate guard rejects repeatable read');
select throws_ok($$insert into public.savings_contributions(goal_id, amount, date)
  values ((select goal_id from b1_isolation_ids), 1, current_date)$$,
  '25000', null, 'contribution aggregate guard rejects repeatable read');

select * from finish();
rollback;
