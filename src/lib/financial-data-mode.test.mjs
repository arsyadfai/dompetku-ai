import assert from "node:assert/strict";
import test from "node:test";
import { getFinancialDataMode } from "./financial-data-mode.ts";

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
