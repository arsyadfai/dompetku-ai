-- Isolated Auth/RLS proof-of-concept table. This is not a financial data migration.
create table public.auth_poc_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  label text not null check (char_length(label) between 1 and 80),
  created_at timestamptz not null default now()
);

create index auth_poc_records_user_id_idx on public.auth_poc_records (user_id, id);

alter table public.auth_poc_records enable row level security;
alter table public.auth_poc_records force row level security;

revoke all on table public.auth_poc_records from public, anon, authenticated;
grant select, insert, update, delete on table public.auth_poc_records to authenticated;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.auth_poc_session_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.sessions as session_row
    where session_row.id::text = (select auth.jwt() ->> 'session_id')
      and session_row.user_id = (select auth.uid())
  );
$$;

revoke all on function private.auth_poc_session_is_active() from public, anon, authenticated;
grant execute on function private.auth_poc_session_is_active() to authenticated;

create policy "poc records select own" on public.auth_poc_records
  for select to authenticated using (
    (select auth.uid()) = user_id and (select private.auth_poc_session_is_active())
  );
create policy "poc records insert own" on public.auth_poc_records
  for insert to authenticated with check (
    (select auth.uid()) = user_id and (select private.auth_poc_session_is_active())
  );
create policy "poc records update own" on public.auth_poc_records
  for update to authenticated using (
    (select auth.uid()) = user_id and (select private.auth_poc_session_is_active())
  ) with check (
    (select auth.uid()) = user_id and (select private.auth_poc_session_is_active())
  );
create policy "poc records delete own" on public.auth_poc_records
  for delete to authenticated using (
    (select auth.uid()) = user_id and (select private.auth_poc_session_is_active())
  );
