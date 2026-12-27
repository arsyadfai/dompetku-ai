import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const tokenA = process.env.SUPABASE_RLS_TEST_USER_A_TOKEN;
const tokenB = process.env.SUPABASE_RLS_TEST_USER_B_TOKEN;
const refreshTokenA = process.env.SUPABASE_RLS_TEST_USER_A_REFRESH_TOKEN;
const ready = Boolean(url && key && tokenA && tokenB);

function client(accessToken) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

test("auth RLS PoC isolates user A, user B, and anonymous requests", { skip: !ready }, async () => {
  const a = client(tokenA);
  const b = client(tokenB);
  const anonymous = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data: aUserData, error: aUserError } = await a.auth.getUser(tokenA);
  const { data: bUserData, error: bUserError } = await b.auth.getUser(tokenB);
  assert.equal(aUserError, null);
  assert.equal(bUserError, null);
  assert.ok(aUserData.user?.id);
  assert.ok(bUserData.user?.id);
  assert.notEqual(aUserData.user.id, bUserData.user.id, "the two test tokens must belong to different users");

  let recordId;
  try {
    const { data: inserted, error: insertError } = await a
      .from("auth_poc_records")
      .insert({ label: `rls-test-${crypto.randomUUID()}` })
      .select("id,user_id,label")
      .single();
    assert.equal(insertError, null);
    assert.equal(inserted.user_id, aUserData.user.id);
    recordId = inserted.id;

    const { data: aRows, error: aReadError } = await a.from("auth_poc_records").select("id").eq("id", recordId);
    assert.equal(aReadError, null);
    assert.equal(aRows.length, 1);

    const { data: bRows, error: bReadError } = await b.from("auth_poc_records").select("id").eq("id", recordId);
    assert.equal(bReadError, null);
    assert.equal(bRows.length, 0);

    const { data: bUpdated, error: bUpdateError } = await b
      .from("auth_poc_records").update({ label: "forged-update" }).eq("id", recordId).select("id");
    assert.equal(bUpdateError, null);
    assert.equal(bUpdated.length, 0);
    const { data: bDeleted, error: bDeleteError } = await b
      .from("auth_poc_records").delete().eq("id", recordId).select("id");
    assert.equal(bDeleteError, null);
    assert.equal(bDeleted.length, 0);

    const { error: forgedInsertError } = await b.from("auth_poc_records").insert({
      user_id: aUserData.user.id,
      label: "forged-owner",
    });
    assert.ok(forgedInsertError, "user B must not insert a row owned by user A");

    const { data: anonRows, error: anonReadError } = await anonymous
      .from("auth_poc_records").select("id").eq("id", recordId);
    assert.equal(anonRows, null);
    assert.equal(anonReadError?.code, "42501");
    assert.match(anonReadError?.message ?? "", /permission denied/i);
    const { error: anonInsertError } = await anonymous.from("auth_poc_records").insert({ label: "anonymous" });
    assert.equal(anonInsertError?.code, "42501");
    assert.match(anonInsertError?.message ?? "", /permission denied/i);

    const { data: unchanged, error: unchangedError } = await a
      .from("auth_poc_records").select("label").eq("id", recordId).single();
    assert.equal(unchangedError, null);
    assert.notEqual(unchanged.label, "forged-update");
  } finally {
    if (recordId) await a.from("auth_poc_records").delete().eq("id", recordId);
  }
});

test("Auth refresh and local logout invalidate the test refresh token", { skip: !ready || !refreshTokenA }, async () => {
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: initial, error: setSessionError } = await supabase.auth.setSession({
    access_token: tokenA,
    refresh_token: refreshTokenA,
  });
  assert.equal(setSessionError, null);
  assert.ok(initial.session);

  const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
  assert.equal(refreshError, null);
  assert.ok(refreshed.session?.access_token);
  assert.ok(refreshed.session?.refresh_token);

  const refreshedAccessToken = refreshed.session.access_token;
  const refreshedRefreshToken = refreshed.session.refresh_token;
  const refreshedUser = client(refreshedAccessToken);
  const { data: liveRecord, error: liveInsertError } = await refreshedUser
    .from("auth_poc_records")
    .insert({ label: `session-live-${crypto.randomUUID()}` })
    .select("id")
    .single();
  assert.equal(liveInsertError, null, "the newest refreshed access token must pass the active-session RLS gate");
  assert.ok(liveRecord.id);
  const { error: cleanupError } = await refreshedUser.from("auth_poc_records").delete().eq("id", liveRecord.id);
  assert.equal(cleanupError, null);

  const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
  assert.equal(signOutError, null);
  const { error: replayRefreshError } = await supabase.auth.refreshSession({ refresh_token: refreshedRefreshToken });
  assert.ok(replayRefreshError, "the latest rotated refresh token must not be reusable after local logout");

  const staleAccessClient = client(refreshedAccessToken);
  const { error: staleAccessWriteError } = await staleAccessClient
    .from("auth_poc_records")
    .insert({ label: `session-replay-${crypto.randomUUID()}` })
    .select("id");
  assert.equal(staleAccessWriteError?.code, "42501");
  assert.match(staleAccessWriteError?.message ?? "", /row-level security/i);
});
