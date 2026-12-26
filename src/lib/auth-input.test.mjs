import test from "node:test";
import assert from "node:assert/strict";
import { getAuthPoCUnavailableReason, getAuthSiteUrl, getSupabasePublicConfig, isAuthPoCEnabled } from "./supabase/config.ts";
import { hasRecoveryAuthenticationMethod, parseCredentials, parseEmail, safeInternalPath } from "./supabase/auth-input.ts";
import { forwardSupabaseHeaders } from "./supabase/proxy-headers.ts";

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

test("Supabase cache headers are forwarded to the final proxy response", () => {
  const responseHeaders = new Headers({ "x-existing": "kept" });
  forwardSupabaseHeaders(responseHeaders, { "cache-control": "private, no-store", pragma: "no-cache" });
  assert.equal(responseHeaders.get("cache-control"), "private, no-store");
  assert.equal(responseHeaders.get("pragma"), "no-cache");
  assert.equal(responseHeaders.get("x-existing"), "kept");
  forwardSupabaseHeaders(responseHeaders);
  assert.equal(responseHeaders.get("cache-control"), "private, no-store");
});
