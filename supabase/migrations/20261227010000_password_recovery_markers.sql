-- Atomically consume one server-verified, HMAC-signed recovery marker per Auth session.
-- This migration contains no financial data and is not applied until staging QA is approved.
create table private.password_recovery_consumptions (
  marker_id_hash text primary key check (marker_id_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null unique references auth.sessions (id) on delete cascade,
  expires_at timestamptz not null,
  consumed_at timestamptz not null default pg_catalog.now()
);

alter table private.password_recovery_consumptions enable row level security;
alter table private.password_recovery_consumptions force row level security;
revoke all on table private.password_recovery_consumptions from public, anon, authenticated;

-- The HMAC is verified by the server before this RPC. The RPC deliberately does not
-- inspect AMR: it records one use for the active caller's user/session pair only.
create or replace function public.consume_password_recovery_marker(
  p_marker_id_hash text,
  p_expires_at timestamptz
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
begin
  if v_user_id is null
    or p_marker_id_hash is null
    or p_marker_id_hash !~ '^[0-9a-f]{64}$'
    or p_expires_at is null
    or p_expires_at <= pg_catalog.now()
    or p_expires_at > pg_catalog.now() + interval '10 minutes' then
    return false;
  end if;

  begin
    v_session_id := nullif(v_claims ->> 'session_id', '')::uuid;
  exception when invalid_text_representation then
    return false;
  end;

  if v_session_id is null
    or (v_claims ->> 'sub') is distinct from v_user_id::text
    or not exists (
      select 1
      from auth.sessions as session_row
      where session_row.id = v_session_id
        and session_row.user_id = v_user_id
    ) then
    return false;
  end if;

  insert into private.password_recovery_consumptions (marker_id_hash, user_id, session_id, expires_at)
  values (p_marker_id_hash, v_user_id, v_session_id, p_expires_at)
  on conflict do nothing;
  return found;
end;
$$;

revoke all on function public.consume_password_recovery_marker(text, timestamptz) from public, anon, authenticated;
grant execute on function public.consume_password_recovery_marker(text, timestamptz) to authenticated;

-- Remove the issuer from the earlier, still-unapplied draft if it exists in a test database.
drop function if exists public.issue_password_recovery_marker(text, integer);
