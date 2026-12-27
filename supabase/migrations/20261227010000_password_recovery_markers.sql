-- One-time, short-lived server-side authorization for password reset.
-- It contains no financial data and stores only a hash of the HttpOnly marker.
create table private.password_recovery_markers (
  marker_hash text primary key check (marker_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null references auth.sessions (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default pg_catalog.now()
);

alter table private.password_recovery_markers enable row level security;
alter table private.password_recovery_markers force row level security;
revoke all on table private.password_recovery_markers from public, anon, authenticated;

create or replace function public.issue_password_recovery_marker(
  p_marker_hash text,
  p_ttl_seconds integer default 600
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claims jsonb := auth.jwt();
  v_user_id uuid := auth.uid();
  v_session_id uuid;
  v_amr jsonb;
begin
  if v_user_id is null
    or p_marker_hash is null
    or p_marker_hash !~ '^[0-9a-f]{64}$'
    or p_ttl_seconds is null
    or p_ttl_seconds < 1
    or p_ttl_seconds > 600 then
    return false;
  end if;

  begin
    v_session_id := nullif(v_claims ->> 'session_id', '')::uuid;
  exception when invalid_text_representation then
    return false;
  end;

  v_amr := case
    when pg_catalog.jsonb_typeof(v_claims -> 'amr') = 'array' then v_claims -> 'amr'
    else '[]'::jsonb
  end;
  if v_session_id is null
    or (v_claims ->> 'sub') is distinct from v_user_id::text
    or not exists (
      select 1
      from pg_catalog.jsonb_array_elements(v_amr) as amr_item(value)
      where amr_item.value ->> 'method' = 'recovery'
    )
    or not exists (
      select 1
      from auth.sessions as session_row
      where session_row.id = v_session_id
        and session_row.user_id = v_user_id
    ) then
    return false;
  end if;

  delete from private.password_recovery_markers
  where expires_at <= pg_catalog.now();

  insert into private.password_recovery_markers (marker_hash, user_id, session_id, expires_at)
  values (p_marker_hash, v_user_id, v_session_id, pg_catalog.now() + pg_catalog.make_interval(secs => p_ttl_seconds));
  return true;
exception when unique_violation then
  return false;
end;
$$;

create or replace function public.consume_password_recovery_marker(p_marker_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claims jsonb := auth.jwt();
  v_user_id uuid := auth.uid();
  v_session_id uuid;
  v_amr jsonb;
begin
  if v_user_id is null or p_marker_hash is null or p_marker_hash !~ '^[0-9a-f]{64}$' then
    return false;
  end if;

  begin
    v_session_id := nullif(v_claims ->> 'session_id', '')::uuid;
  exception when invalid_text_representation then
    return false;
  end;

  v_amr := case
    when pg_catalog.jsonb_typeof(v_claims -> 'amr') = 'array' then v_claims -> 'amr'
    else '[]'::jsonb
  end;
  if v_session_id is null
    or (v_claims ->> 'sub') is distinct from v_user_id::text
    or not exists (
      select 1
      from pg_catalog.jsonb_array_elements(v_amr) as amr_item(value)
      where amr_item.value ->> 'method' = 'recovery'
    )
    or not exists (
      select 1
      from auth.sessions as session_row
      where session_row.id = v_session_id
        and session_row.user_id = v_user_id
    ) then
    return false;
  end if;

  delete from private.password_recovery_markers
  where marker_hash = p_marker_hash
    and user_id = v_user_id
    and session_id = v_session_id
    and expires_at > pg_catalog.now();
  return found;
end;
$$;

revoke all on function public.issue_password_recovery_marker(text, integer) from public, anon, authenticated;
revoke all on function public.consume_password_recovery_marker(text) from public, anon, authenticated;
grant execute on function public.issue_password_recovery_marker(text, integer) to authenticated;
grant execute on function public.consume_password_recovery_marker(text) to authenticated;
