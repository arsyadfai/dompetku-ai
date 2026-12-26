import test from "node:test";
import assert from "node:assert/strict";
import { getAuthSiteUrl, getSupabasePublicConfig } from "./supabase/config.ts";
import { parseCredentials, parseEmail, safeInternalPath } from "./supabase/auth-input.ts";

test("Supabase config fails closed and accepts a valid project URL/key pair", () => {
  assert.equal(getSupabasePublicConfig({}), null);
  assert.equal(getSupabasePublicConfig({ NEXT_PUBLIC_SUPABASE_URL: "bad", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "some-long-key-value" }), null);
  assert.deepEqual(
    getSupabasePublicConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co/", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test-value" }),
    { url: "https://demo.supabase.co", publishableKey: "sb_publishable_test-value" },
  );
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
