import assert from "node:assert/strict";
import test from "node:test";
import { demoBudgets, demoFinancialReport, demoSavings, demoTransactionPayload, demoTransactions } from "./demo-data.ts";
import { demoWriteBlocked, isDemoOnly } from "./deployment-mode.ts";
import { validTransaction } from "./validation.ts";
import { isFinancialReport } from "./financial-report.ts";
import { getReportPeriod } from "./financial-periods.mjs";

const TODAY = "2026-12-26";

test("demo mode is opt-in outside Vercel and fail-closed for Vercel deployments", () => {
  assert.equal(isDemoOnly({}), false);
  assert.equal(isDemoOnly({ PUNDIRA_DEMO_ONLY: "false" }), false);
  assert.equal(isDemoOnly({ PUNDIRA_DEMO_ONLY: "true" }), true);
  assert.equal(isDemoOnly({ PUNDIRA_DEMO_ONLY: "1" }), true);
  assert.equal(isDemoOnly({ PUNDIRA_DEMO_ONLY: "typo" }), true);
  assert.equal(isDemoOnly({ VERCEL: "1", PUNDIRA_DEMO_ONLY: "false" }), true);
});

test("fictional transactions are valid, deterministic and never dated in the future", () => {
  const records = demoTransactions(TODAY);
  assert.equal(records.length,54);
  assert.deepEqual(records,demoTransactions(TODAY));
  assert.equal(new Set(records.map(t=>t.id)).size,records.length);
  assert.ok(records.every(t=>validTransaction(t,TODAY)));
  assert.ok(demoTransactions("2027-01-01").every(t=>validTransaction(t,"2027-01-01")));
  assert.equal(new Set(records.map(t=>t.date.slice(0,7))).size,6);
});

test("demo payload totals are computed from the same fictional transaction set", () => {
  const p=demoTransactionPayload(TODAY);
  assert.equal(p.demoOnly,true);
  for (const kind of ["income","expense"]) {
    assert.equal(p.totals[kind].value,p.transactions.filter(t=>t.type===kind).reduce((sum,t)=>sum+t.amount,0));
    assert.equal(p.totals[kind].error,null);
  }
});

test("demo budget spending matches expense records in selected month only", () => {
  const budgets=demoBudgets("2026-12",TODAY);
  assert.ok(budgets.length>0);
  for(const b of budgets) {
    assert.equal(b.spent,demoTransactions(TODAY).filter(t=>t.type==="expense"&&t.date.slice(0,7)===b.month&&t.category===b.category).reduce((sum,t)=>sum+t.amount,0));
  }
  assert.deepEqual(demoBudgets("2020-01",TODAY),[]);
});

test("demo goal progress uses its fictional contributions, with no transaction writes", () => {
  const { goals,contributions }=demoSavings(TODAY);
  for(const goal of goals) {
    assert.equal(goal.saved,contributions.filter(c=>c.goalId===goal.id).reduce((sum,c)=>sum+c.amount,0));
    assert.equal(goal.status,"running");
  }
  assert.ok(contributions.every(c=>c.date<=TODAY));
  assert.ok(goals.every(g=>g.targetDate>TODAY));
});

test("demo analysis returns a local report scoped to the selected period", () => {
  const report=demoFinancialReport("previous",TODAY);
  const period=getReportPeriod("previous",TODAY);
  const records=demoTransactions(TODAY).filter(t=>t.date>=period.startDate&&t.date<=period.endDate);
  assert.equal(report.financialOverview.income,records.filter(t=>t.type==="income").reduce((sum,t)=>sum+t.amount,0));
  assert.equal(report.financialOverview.expense,records.filter(t=>t.type==="expense").reduce((sum,t)=>sum+t.amount,0));
  assert.ok(report.summary.includes("fiktif"));
  assert.equal(isFinancialReport(report),true);
  assert.ok(report.limitations[0].includes("Tidak ada permintaan ke Gemini"));
});

test("demo write attempts return an explicit read-only response", async () => {
  const response=demoWriteBlocked();
  assert.equal(response.status,403);
  assert.equal(response.headers.get("Cache-Control"),"no-store");
  assert.match((await response.json()).error,/Perubahan data dinonaktifkan/);
});
