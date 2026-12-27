import test from "node:test";
import assert from "node:assert/strict";
import { getAuthPoCUnavailableReason, getAuthSiteUrl, getSupabasePublicConfig, isAuthPoCEnabled } from "./supabase/config.ts";
import { hasRecoveryAuthenticationMethod, parseCredentials, parseEmail, safeInternalPath } from "./supabase/auth-input.ts";
import { forwardSupabaseHeaders } from "./supabase/proxy-headers.ts";
import { createServerCookieAdapter } from "./supabase/cookie-adapter.ts";
import { completeRecoveryWithMarker, createRecoveryMarker, getVerifiedRecoveryContext, hashRecoveryMarker } from "./supabase/recovery-marker.ts";

test("Supabase config fails closed and accepts a valid project URL/key pair", () => {
  assert.equal(getSupabasePublicConfig({}), null);
  assert.equal(getSupabasePublicConfig({ NEXT_PUBLIC_SUPABASE_URL: "bad", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "some-long-key-value" }), null);
  assert.equal(getSupabasePublicConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "eyJhbGciOiJIUzI1NiJ9.payload.signature" }), null);
  assert.equal(getSupabasePublicConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_do-not-accept" }), null);
  assert.deepEqual(
    getSupabasePublicConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co/", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test-value" }),
    { url: "https://demo.supabase.co", publishableKey: "sb_publishable_test-value" },
  );
});

test("Auth PoC is disabled by either demo guard and enabled only with a publishable key", () => {
  const config = {
    NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test-value",
  };
  assert.equal(isAuthPoCEnabled({ ...config }), true);
  assert.equal(isAuthPoCEnabled({ ...config, PUNDIRA_DEMO_ONLY: "true" }), false);
  assert.equal(isAuthPoCEnabled({ ...config, VERCEL: "1", PUNDIRA_DEMO_ONLY: "false" }), false);
  assert.equal(isAuthPoCEnabled({ NEXT_PUBLIC_SUPABASE_URL: config.NEXT_PUBLIC_SUPABASE_URL }), false);
  assert.equal(getAuthPoCUnavailableReason({ ...config, PUNDIRA_DEMO_ONLY: "true" }), "demo");
  assert.equal(getAuthPoCUnavailableReason({ NEXT_PUBLIC_SUPABASE_URL: config.NEXT_PUBLIC_SUPABASE_URL }), "configuration");
});

test("auth origin accepts HTTPS and localhost only", () => {
  assert.equal(getAuthSiteUrl({ PUNDIRA_SITE_URL: "https://pundira.test/" }), "https://pundira.test");
  assert.equal(getAuthSiteUrl({ PUNDIRA_SITE_URL: "http://localhost:3000" }), "http://localhost:3000");
  assert.throws(() => getAuthSiteUrl({ PUNDIRA_SITE_URL: "http://pundira.test" }));
  assert.throws(() => getAuthSiteUrl({ PUNDIRA_SITE_URL: "https://pundira.test/path" }));
});

test("credentials and email inputs are normalized and bounded", () => {
  const form = new FormData();
  form.set("email", "  Person@Example.com ");
  form.set("password", "a-secure-password");
  assert.deepEqual(parseCredentials(form), { email: "person@example.com", password: "a-secure-password" });
  assert.equal(parseEmail(form), "person@example.com");
  form.set("password", "short");
  assert.equal(parseCredentials(form), null);
  form.set("email", "not an email");
  assert.equal(parseEmail(form), null);
});

test("auth callback path is constrained to a local path allowlist", () => {
  assert.equal(safeInternalPath("/reset-password?step=1"), "/reset-password?step=1");
  assert.equal(safeInternalPath("/api/private"), "/");
  assert.equal(safeInternalPath("https://elsewhere.test"), "/");
  assert.equal(safeInternalPath("//elsewhere.test"), "/");
  assert.equal(safeInternalPath("/\\elsewhere.test"), "/");
});

test("only a verified recovery AMR may complete a password recovery", () => {
  assert.equal(hasRecoveryAuthenticationMethod({ amr: [{ method: "recovery", timestamp: 1 }] }), true);
  assert.equal(hasRecoveryAuthenticationMethod({ amr: [{ method: "password", timestamp: 1 }] }), false);
  assert.equal(hasRecoveryAuthenticationMethod({}), false);
  assert.equal(hasRecoveryAuthenticationMethod({ amr: [null, "recovery", { method: "otp" }] }), false);
});

const recoveryClaims = {
  sub: "user-a",
  session_id: "6d92cdea-e18f-41a7-923d-15c8fe8a34c0",
  amr: [{ method: "recovery", timestamp: 1 }],
};

test("recovery marker is random, hashed, and bound to verified user and session claims", () => {
  const first = createRecoveryMarker();
  const second = createRecoveryMarker();
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);
  assert.match(hashRecoveryMarker(first), /^[a-f0-9]{64}$/);
  assert.equal(hashRecoveryMarker("short"), null);
  assert.deepEqual(getVerifiedRecoveryContext(recoveryClaims, "user-a"), {
    userId: "user-a",
    sessionId: recoveryClaims.session_id,
  });
  assert.equal(getVerifiedRecoveryContext(recoveryClaims, "user-b"), null);
  assert.equal(getVerifiedRecoveryContext({ ...recoveryClaims, session_id: "bad" }, "user-a"), null);
  assert.equal(getVerifiedRecoveryContext({ ...recoveryClaims, amr: [{ method: "otp" }] }, "user-a"), null);
  assert.equal(getVerifiedRecoveryContext({ ...recoveryClaims, amr: [{ method: "password" }] }, "user-a"), null);
});

test("recovery marker completion consumes once before password update and session revoke", async () => {
  const marker = createRecoveryMarker();
  const markerHash = hashRecoveryMarker(marker);
  const stored = new Set([markerHash]);
  const events = [];
  const result = await completeRecoveryWithMarker({
    claims: recoveryClaims,
    verifiedUserId: "user-a",
    marker,
    consumeMarker: async (hash, context) => {
      assert.equal(context.userId, "user-a");
      assert.equal(context.sessionId, recoveryClaims.session_id);
      const available = stored.delete(hash);
      events.push("consume");
      return available;
    },
    updatePassword: async () => { events.push("update"); return true; },
    revokeSession: async () => { events.push("revoke"); return true; },
  });
  assert.equal(result, "success");
  assert.deepEqual(events, ["consume", "update", "revoke"]);

  const replay = await completeRecoveryWithMarker({
    claims: recoveryClaims,
    verifiedUserId: "user-a",
    marker,
    consumeMarker: async (hash) => stored.delete(hash),
    updatePassword: async () => { assert.fail("replay must not update a password"); },
    revokeSession: async () => true,
  });
  assert.equal(replay, "invalid");
});

test("ordinary password and signup OTP sessions cannot enter recovery completion", async () => {
  for (const claims of [
    { ...recoveryClaims, amr: [{ method: "password" }] },
    { ...recoveryClaims, amr: [{ method: "otp" }] },
  ]) {
    let consumed = false;
    const result = await completeRecoveryWithMarker({
      claims,
      verifiedUserId: "user-a",
      marker: createRecoveryMarker(),
      consumeMarker: async () => { consumed = true; return true; },
      updatePassword: async () => { assert.fail("non-recovery session must not update a password"); },
      revokeSession: async () => true,
    });
    assert.equal(result, "invalid");
    assert.equal(consumed, false);
  }
});

test("wrong, expired, and replayed markers fail closed", async () => {
  const validMarker = createRecoveryMarker();
  const wrongMarker = createRecoveryMarker();
  const validHash = hashRecoveryMarker(validMarker);
  const expiredMarker = createRecoveryMarker();
  const expiredHash = hashRecoveryMarker(expiredMarker);
  const stored = new Map([[validHash, Date.now() + 60_000], [expiredHash, Date.now() - 1]]);
  const consume = async (hash) => {
    const expiresAt = stored.get(hash);
    if (!expiresAt || expiresAt <= Date.now()) return false;
    stored.delete(hash);
    return true;
  };
  const check = (marker) => completeRecoveryWithMarker({
    claims: recoveryClaims,
    verifiedUserId: "user-a",
    marker,
    consumeMarker: async (hash) => consume(hash),
    updatePassword: async () => true,
    revokeSession: async () => true,
  });
  assert.equal(await check(wrongMarker), "invalid");
  assert.equal(await check(createRecoveryMarker()), "invalid");
  assert.equal(await check(validMarker), "success");
  assert.equal(await check(validMarker), "invalid");
  assert.equal(await check(expiredMarker), "invalid");
});

test("Supabase cache headers are forwarded to the final proxy response", () => {
  const responseHeaders = new Headers({ "x-existing": "kept" });
  forwardSupabaseHeaders(responseHeaders, { "cache-control": "private, no-store", pragma: "no-cache" });
  assert.equal(responseHeaders.get("cache-control"), "private, no-store");
  assert.equal(responseHeaders.get("pragma"), "no-cache");
  assert.equal(responseHeaders.get("x-existing"), "kept");
  forwardSupabaseHeaders(responseHeaders);
  assert.equal(responseHeaders.get("cache-control"), "private, no-store");
});

test("SSR cookie adapter reads and writes HttpOnly cookies with environment-safe flags", () => {
  const received = [];
  const cookieStore = {
    getAll: () => [{ name: "sb-session", value: "opaque-cookie-value" }],
    set: (...args) => received.push(args),
  };
  const adapter = createServerCookieAdapter(cookieStore, true);
  assert.deepEqual(adapter.getAll(), [{ name: "sb-session", value: "opaque-cookie-value" }]);
  adapter.setAll([{ name: "sb-session", value: "rotated-cookie-value", options: { maxAge: 3600 } }]);
  assert.deepEqual(received, [["sb-session", "rotated-cookie-value", {
    maxAge: 3600,
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
  }]]);

  const developmentWrites = [];
  createServerCookieAdapter({ ...cookieStore, set: (...args) => developmentWrites.push(args) }, false)
    .setAll([{ name: "sb-session", value: "local-cookie", options: {} }]);
  assert.equal(developmentWrites[0][2].httpOnly, true);
  assert.equal(developmentWrites[0][2].secure, false);
  assert.equal(developmentWrites[0][2].sameSite, "lax");
});
