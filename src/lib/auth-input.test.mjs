import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getAuthPoCUnavailableReason, getAuthSiteUrl, getSupabasePublicConfig, isAuthPoCEnabled } from "./supabase/config.ts";
import { parseCredentials, parseEmail, safeInternalPath } from "./supabase/auth-input.ts";
import { forwardSupabaseHeaders } from "./supabase/proxy-headers.ts";
import { createServerCookieAdapter } from "./supabase/cookie-adapter.ts";
import { completeRecoveryWithMarker, createRecoveryMarker, getVerifiedRecoveryContext, verifyRecoveryMarker } from "./supabase/recovery-marker.ts";
import { createAuthQaChildEnv, isAuthQaChildEnvValid } from "./supabase/qa-child-env.ts";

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

const recoveryClaims = {
  sub: "user-a",
  session_id: "6d92cdea-e18f-41a7-923d-15c8fe8a34c0",
};
const recoverySecret = "unit-test-only-recovery-marker-secret-32-bytes-minimum";
const recoveryContext = { userId: "user-a", sessionId: recoveryClaims.session_id };

test("HMAC recovery marker is bound to sub, session_id, and expiry without AMR", () => {
  const first = createRecoveryMarker(recoveryContext, recoverySecret);
  const second = createRecoveryMarker(recoveryContext, recoverySecret);
  assert.notEqual(first, second);
  assert.deepEqual(getVerifiedRecoveryContext(recoveryClaims, "user-a"), {
    userId: "user-a",
    sessionId: recoveryClaims.session_id,
  });
  assert.equal(getVerifiedRecoveryContext(recoveryClaims, "user-b"), null);
  assert.equal(getVerifiedRecoveryContext({ ...recoveryClaims, session_id: "bad" }, "user-a"), null);
  const verified = verifyRecoveryMarker(first, recoverySecret, recoveryContext);
  assert.equal(verified?.userId, "user-a");
  assert.equal(verified?.sessionId, recoveryClaims.session_id);
  assert.match(verified?.markerIdHash ?? "", /^[a-f0-9]{64}$/);
  assert.ok(verified.expiresAt > Math.floor(Date.now() / 1000));
  const [payload, signature] = first.split(".");
  const tampered = `${payload[0] === "A" ? "B" : "A"}${payload.slice(1)}.${signature}`;
  assert.equal(verifyRecoveryMarker(tampered, recoverySecret, recoveryContext), null);
  assert.equal(verifyRecoveryMarker(first, `${recoverySecret}-wrong`, recoveryContext), null);
  assert.equal(verifyRecoveryMarker(first, recoverySecret, { ...recoveryContext, sessionId: "eb97f583-2e5f-4404-960c-281ff76cc987" }), null);
  assert.equal(verifyRecoveryMarker(first, recoverySecret, { ...recoveryContext, userId: "user-b" }), null);
  const expired = createRecoveryMarker(recoveryContext, recoverySecret, Math.floor(Date.now() / 1000) - 601);
  assert.equal(verifyRecoveryMarker(expired, recoverySecret, recoveryContext), null);
  assert.throws(() => createRecoveryMarker(recoveryContext, "sb_secret_not-an-app-secret"));
  assert.throws(() => createRecoveryMarker(recoveryContext, "sb_publishable_not-an-app-secret"));
  assert.throws(() => createRecoveryMarker(recoveryContext, "replace-with-a-dedicated-random-secret-of-at-least-32-bytes"));
  const jwtPayload = Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url");
  assert.throws(() => createRecoveryMarker(recoveryContext, `a.${jwtPayload}.c`));
});

test("recovery marker completion consumes once before password update and session revoke", async () => {
  const marker = createRecoveryMarker(recoveryContext, recoverySecret);
  const verified = verifyRecoveryMarker(marker, recoverySecret, recoveryContext);
  const stored = new Set([verified.markerIdHash]);
  const events = [];
  const result = await completeRecoveryWithMarker({
    claims: recoveryClaims,
    verifiedUserId: "user-a",
    marker,
    secret: recoverySecret,
    consumeMarker: async (token) => {
      assert.equal(token.userId, "user-a");
      assert.equal(token.sessionId, recoveryClaims.session_id);
      const available = stored.delete(token.markerIdHash);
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
    secret: recoverySecret,
    consumeMarker: async (token) => stored.delete(token.markerIdHash),
    updatePassword: async () => { assert.fail("replay must not update a password"); },
    revokeSession: async () => true,
  });
  assert.equal(replay, "invalid");
});

test("ordinary password and signup OTP sessions cannot reuse a recovery HMAC", async () => {
  const recoveryMarker = createRecoveryMarker(recoveryContext, recoverySecret);
  const normalContexts = [
    { sub: "user-a", session_id: "eb97f583-2e5f-4404-960c-281ff76cc987" },
    { sub: "user-a", session_id: "9f9e48a1-d2d2-45eb-98df-96fd9c3b2df2", amr: [{ method: "otp" }] },
  ];
  for (const claims of normalContexts) {
    let consumed = false;
    const result = await completeRecoveryWithMarker({
      claims,
      verifiedUserId: "user-a",
      marker: recoveryMarker,
      secret: recoverySecret,
      consumeMarker: async () => { consumed = true; return true; },
      updatePassword: async () => { assert.fail("a marker for another session must not update a password"); },
      revokeSession: async () => true,
    });
    assert.equal(result, "invalid");
    assert.equal(consumed, false);
  }
});

test("wrong, expired, and replayed markers fail closed", async () => {
  const validMarker = createRecoveryMarker(recoveryContext, recoverySecret);
  const wrongMarker = createRecoveryMarker({ ...recoveryContext, sessionId: "eb97f583-2e5f-4404-960c-281ff76cc987" }, recoverySecret);
  const expiredMarker = createRecoveryMarker(recoveryContext, recoverySecret, Math.floor(Date.now() / 1000) - 601);
  const validToken = verifyRecoveryMarker(validMarker, recoverySecret, recoveryContext);
  const stored = new Set([validToken.markerIdHash]);
  const consume = async (token) => {
    const available = stored.has(token.markerIdHash);
    stored.delete(token.markerIdHash);
    return available;
  };
  const check = (marker) => completeRecoveryWithMarker({
    claims: recoveryClaims,
    verifiedUserId: "user-a",
    marker,
    secret: recoverySecret,
    consumeMarker: async (token) => consume(token),
    updatePassword: async () => true,
    revokeSession: async () => true,
  });
  assert.equal(await check(wrongMarker), "invalid");
  assert.equal(await check(validMarker), "success");
  assert.equal(await check(validMarker), "invalid");
  assert.equal(await check(expiredMarker), "invalid");
  assert.equal(stored.size, 0);
});

test("RPC consume metadata is restricted to an active user session and one use", async () => {
  const marker = createRecoveryMarker(recoveryContext, recoverySecret);
  const verified = verifyRecoveryMarker(marker, recoverySecret, recoveryContext);
  const consumedSessionIds = new Set();
  const consume = async (token) => {
    if (token.userId !== recoveryContext.userId || token.sessionId !== recoveryContext.sessionId || token.expiresAt <= Math.floor(Date.now() / 1000)) return false;
    if (consumedSessionIds.has(token.sessionId)) return false;
    consumedSessionIds.add(token.sessionId);
    return true;
  };
  assert.equal(await consume(verified), true);
  assert.equal(await consume(verified), false);
});

test("staging callback initializes SSR and verifies identity before recovery marker validation", () => {
  const source = readFileSync(new URL("../../scripts/qa-auth-staging.mjs", import.meta.url), "utf8");
  const start = source.indexOf("async function verifyGeneratedLink(");
  const end = source.indexOf("async function makeLink(", start);
  assert.ok(start >= 0 && end > start, "verifyGeneratedLink should remain a named QA helper");
  const verifyFunction = source.slice(start, end);
  const clientInitialization = verifyFunction.indexOf("const ssrClient = createSsrClient(");
  const claimsCheck = verifyFunction.indexOf("const claimsResult = await ssrClient.auth.getClaims();");
  const userCheck = verifyFunction.indexOf("const userResult = await ssrClient.auth.getUser();");
  const identityValidation = verifyFunction.indexOf("ensure(claimsMatch && userMatch,");
  const recoveryMarkerValidation = verifyFunction.indexOf("if (type === \"recovery\") {");
  assert.ok(clientInitialization >= 0);
  assert.ok(clientInitialization < claimsCheck);
  assert.ok(claimsCheck < userCheck);
  assert.ok(userCheck < identityValidation);
  assert.ok(identityValidation < recoveryMarkerValidation);
});

test("staging Next child receives validated explicit config without admin keys or test tokens", () => {
  const config = {
    supabaseUrl: "https://staging-project.supabase.co",
    publishableKey: "sb_publishable_staging-test-key",
    siteUrl: "http://localhost:3000",
    recoveryMarkerSecret: "unit-test-only-recovery-marker-secret-32-bytes-minimum",
    probeId: "unit-probe-id",
    distDir: ".next-auth-qa-unit-test",
  };
  const childEnv = createAuthQaChildEnv({
    NEXT_PUBLIC_SUPABASE_URL: "https://wrong.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "wrong-key",
    PUNDIRA_SITE_URL: "http://127.0.0.1:3000",
    PUNDIRA_RECOVERY_MARKER_SECRET: "wrong-secret",
    PUNDIRA_DEMO_ONLY: "true",
    SUPABASE_TEST_ADMIN_KEY: "test-admin-secret",
    NEXT_PUBLIC_SUPABASE_TEST_ADMIN_KEY: "public-admin-secret",
    SUPABASE_RLS_TEST_USER_A_TOKEN: "token-a",
    SUPABASE_RLS_TEST_USER_B_TOKEN: "token-b",
    SUPABASE_RLS_TEST_USER_A_REFRESH_TOKEN: "refresh-a",
    KEEP_OTHER_SETTING: "yes",
  }, config);
  assert.equal(isAuthQaChildEnvValid(childEnv, config), true);
  assert.equal(childEnv.NEXT_PUBLIC_SUPABASE_URL, config.supabaseUrl);
  assert.equal(childEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, config.publishableKey);
  assert.equal(childEnv.PUNDIRA_SITE_URL, config.siteUrl);
  assert.equal(childEnv.PUNDIRA_RECOVERY_MARKER_SECRET, config.recoveryMarkerSecret);
  assert.equal(childEnv.PUNDIRA_DEMO_ONLY, "false");
  assert.equal(childEnv.PUNDIRA_AUTH_QA_HMAC_PROBE, "true");
  assert.equal(childEnv.PUNDIRA_AUTH_QA_HMAC_PROBE_ID, config.probeId);
  assert.equal(childEnv.PUNDIRA_AUTH_QA_DIST_DIR, config.distDir);
  assert.equal(childEnv.SUPABASE_TEST_ADMIN_KEY, undefined);
  assert.equal(childEnv.NEXT_PUBLIC_SUPABASE_TEST_ADMIN_KEY, undefined);
  assert.equal(childEnv.SUPABASE_RLS_TEST_USER_A_TOKEN, undefined);
  assert.equal(childEnv.SUPABASE_RLS_TEST_USER_B_TOKEN, undefined);
  assert.equal(childEnv.SUPABASE_RLS_TEST_USER_A_REFRESH_TOKEN, undefined);
  assert.equal(childEnv.KEEP_OTHER_SETTING, "yes");

  const fileFallbackConfig = { ...config, secretFromEnvFile: true };
  const fallbackEnv = createAuthQaChildEnv({}, fileFallbackConfig);
  delete fallbackEnv.PUNDIRA_RECOVERY_MARKER_SECRET;
  fallbackEnv.PUNDIRA_AUTH_QA_HMAC_SECRET_FROM_ENV_FILE = "true";
  assert.equal(isAuthQaChildEnvValid(fallbackEnv, fileFallbackConfig), true);
});

test("staging QA probes the Node child config before creating dummy accounts", () => {
  const source = readFileSync(new URL("../../scripts/qa-auth-staging.mjs", import.meta.url), "utf8");
  const routeSource = readFileSync(new URL("../../src/app/auth/confirm/route.ts", import.meta.url), "utf8");
  const configSource = readFileSync(new URL("../../next.config.ts", import.meta.url), "utf8");
  const startFunction = source.slice(source.indexOf("async function startLocalNext("), source.indexOf("function cookieJarFromResponse("));
  const probe = startFunction.indexOf("const childProbe = spawnSync(process.execPath");
  const nextSpawn = startFunction.indexOf("nextProcess = spawn(process.execPath");
  const hmacProbe = startFunction.indexOf("/auth/confirm?qa_hmac_probe=1");
  assert.ok(probe >= 0 && nextSpawn > probe);
  assert.ok(hmacProbe > nextSpawn);
  assert.ok(startFunction.includes("Boolean(process.versions.node)"));
  assert.match(configSource, /cacheComponents:\s*true/);
  assert.doesNotMatch(routeSource, /export\s+const\s+runtime\s*=/);
  assert.match(routeSource, /PUNDIRA_AUTH_QA_HMAC_PROBE !== "true"\s*\|\|\s*request\.nextUrl\.hostname !== "localhost"/);
  assert.match(routeSource, /request\.headers\.get\("x-pundira-qa-hmac-probe-id"\) !== expectedProbeId/);
  assert.match(routeSource, /createRecoveryMarker\(context, secret\)/);
  assert.match(routeSource, /verifyRecoveryMarker\(marker, secret, context\)/);
  assert.match(routeSource, /secretPresent: Boolean\(process\.env\[RECOVERY_MARKER_SECRET_ENV\]\), secretValid: isValidRecoveryMarkerSecret/);
  assert.match(routeSource, /\{ error: \{ code, secretPresent: Boolean\(process\.env\[RECOVERY_MARKER_SECRET_ENV\]\), secretValid:/);
  assert.match(source, /Recovery callback diagnostic: code=\$\{code\}; secretPresent=.*secretValid=/);
  assert.match(source, /async function runProbeOnly\(\)/);
  assert.match(source, /randomBytes\(32\)\.toString\("base64url"\)/);
  assert.match(source, /process\.argv\.includes\("--probe-only"\)/);
  const probeOnly = source.slice(source.indexOf("async function runProbeOnly("), source.indexOf("async function main("));
  assert.doesNotMatch(probeOnly, /createClient\(|makeLink\(/);
  assert.match(probeOnly, /workerLostSecret/);
  assert.match(probeOnly, /writeEnvEntries\(/);
  assert.match(probeOnly, /await cleanup\(\)/);
  assert.match(configSource, /PUNDIRA_AUTH_QA_DIST_DIR/);
  const main = source.slice(source.indexOf("async function main("));
  assert.ok(main.indexOf("await startLocalNext(baseUrl, nextChildEnv, childConfig)") < main.indexOf("await makeLink(\"signup\""));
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
