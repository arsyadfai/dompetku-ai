import assert from "node:assert/strict";
import test from "node:test";
import { getFinancialDataMode } from "./financial-data-mode.ts";
import { hostedMutationAllowed } from "./deployment-mode.ts";
import { publicSeoOrigin } from "./public-seo.ts";
import { geminiGuidanceEnabled, geminiTipsAvailable } from "./gemini-guidance.ts";

test("financial data stays on SQLite by default and uses Supabase only with an explicit opt-in", () => {
  assert.equal(getFinancialDataMode({}), "sqlite");
  assert.equal(getFinancialDataMode({ PUNDIRA_PRIVATE_DATA_MODE: "false" }), "sqlite");
  assert.equal(getFinancialDataMode({ PUNDIRA_PRIVATE_DATA_MODE: "true" }), "supabase");
});

test("demo guard overrides private data mode and invalid mode values fail closed", () => {
  assert.equal(getFinancialDataMode({ VERCEL: "1", PUNDIRA_PRIVATE_DATA_MODE: "true" }), "demo");
  assert.equal(getFinancialDataMode({ PUNDIRA_DEMO_ONLY: "true", PUNDIRA_PRIVATE_DATA_MODE: "true" }), "demo");
  assert.equal(getFinancialDataMode({ PUNDIRA_PRIVATE_DATA_MODE: "yes" }), "invalid");
});

test("hosted private production is explicit, validated, and never used by previews", () => {
  const env = { VERCEL: "1", VERCEL_ENV: "production", PUNDIRA_HOSTED_PRIVATE_MODE: "true",
    PUNDIRA_DEMO_ONLY: "false", PUNDIRA_PRIVATE_DATA_MODE: "true",
    PUNDIRA_PRODUCTION_SUPABASE_REF: "abcdefghijklmnopqrst",
    NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_only",
    PUNDIRA_RECOVERY_MARKER_SECRET: "a".repeat(64), PUNDIRA_SITE_URL: "https://pundira.example"
  };
  assert.equal(getFinancialDataMode(env), "supabase");
  assert.equal(publicSeoOrigin(env),null);
  assert.equal(publicSeoOrigin({...env,PUNDIRA_PUBLIC_INDEXING:"true"}),env.PUNDIRA_SITE_URL);
  assert.equal(publicSeoOrigin({...env,PUNDIRA_PUBLIC_INDEXING:"true",VERCEL_ENV:"preview"}),null);
  assert.equal(geminiTipsAvailable({...env,NODE_ENV:"production"}),true);
  assert.equal(geminiGuidanceEnabled({...env,NODE_ENV:"production",GEMINI_API_KEY:"test"}),false);
  assert.equal(geminiTipsAvailable({...env,VERCEL_ENV:"preview"}),false);
  assert.equal(hostedMutationAllowed("POST", "/api/transactions", env.PUNDIRA_SITE_URL, env), true);
  assert.equal(hostedMutationAllowed("POST", "/api/transactions", "https://evil.example", env), false);
  assert.equal(hostedMutationAllowed("DELETE", "/api/wallets", null, env), false);
  assert.equal(hostedMutationAllowed("GET", "/api/wallets", null, env), true);
  for (const override of [
    { VERCEL_ENV: "preview" }, { VERCEL_ENV: "" }, { PUNDIRA_HOSTED_PRIVATE_MODE: "" },
    { PUNDIRA_DEMO_ONLY: "true" }, { PUNDIRA_DEMO_ONLY: "" }, { PUNDIRA_PRIVATE_DATA_MODE: "false" },
    { PUNDIRA_PRODUCTION_SUPABASE_REF: "" }, { NEXT_PUBLIC_SUPABASE_URL: "https://other.supabase.co" },
    { NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co/path" },
    { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_not_allowed" },
    { PUNDIRA_RECOVERY_MARKER_SECRET: "weak" }, { PUNDIRA_SITE_URL: "http://localhost:3000" },
    { PUNDIRA_SITE_URL: "https://127.0.0.1" }, { PUNDIRA_SITE_URL: "https://pundira.example/path" }, { PUNDIRA_SITE_URL: "https://user@pundira.example" }
  ]) assert.equal(getFinancialDataMode({ ...env, ...override }), "demo");
});
