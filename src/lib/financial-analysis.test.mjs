import assert from "node:assert/strict";
import test from "node:test";
import { buildFinancialAnalysisContext } from "./financial-analysis.mjs";
import { getReportPeriod } from "./financial-periods.mjs";

const goal = (id, saved, targetAmount, targetDate, status, overTarget = 0) => ({
  id,
  name: `Target ${id}`,
  targetAmount,
  targetDate,
  saved,
  progressPercent: `${Math.round((saved / targetAmount) * 100)}%`,
  status,
  overTarget,
});

test("AI context uses only selected report period across a year boundary", () => {
  const period = getReportPeriod("previous", "2026-01-15");
  const context = buildFinancialAnalysisContext([
    { type: "income", amount: 10_000, category: "Gaji", date: "2025-12-01" },
    { type: "expense", amount: 4_000, category: "Makan", date: "2025-12-31" },
    { type: "income", amount: 99_000, category: "Gaji", date: "2026-01-01" },
  ], [], period);

  assert.deepEqual(context.period, {
    range: "previous",
    monthKeys: ["2025-12"],
    startDate: "2025-12-01",
    endDate: "2025-12-31",
  });
  assert.equal(context.transactionCount, 2);
  assert.deepEqual(context.financialOverview, { income: 10_000, expense: 4_000, balance: 6_000 });
  assert.deepEqual(context.monthly, [{ key: "2025-12", income: 10_000, expense: 4_000 }]);
});

test("empty selected months remain zero and do not borrow transactions from other months", () => {
  const context = buildFinancialAnalysisContext([
    { type: "expense", amount: 7_000, category: "Makan", date: "2025-12-31" },
  ], [], getReportPeriod("month", "2026-01-15"));

  assert.equal(context.transactionCount, 0);
  assert.deepEqual(context.financialOverview, { income: 0, expense: 0, balance: 0 });
  assert.deepEqual(context.monthly, [{ key: "2026-01", income: 0, expense: 0 }]);
  assert.equal(context.expenseByCategory.length, 0);
});

test("savings evidence is server supplied and stays separate from expense and net cash flow", () => {
  const context = buildFinancialAnalysisContext([
    { type: "income", amount: 10_000, category: "Gaji", date: "2026-12-10" },
    { type: "expense", amount: 4_000, category: "Makan", date: "2026-12-11" },
  ], [
    goal(1, 1_250, 1_000, "2026-12-20", "achieved", 250),
    goal(2, 200, 800, "2026-12-23", "late"),
    goal(3, 100, 500, "2026-12-30", "running"),
  ], getReportPeriod("month", "2026-12-24"));

  assert.deepEqual(context.financialOverview, { income: 10_000, expense: 4_000, balance: 6_000 });
  assert.equal(context.savings.goalCount, 3);
  assert.equal(context.savings.totalContributions, 1_550n);
  assert.deepEqual(context.savings.goals.map(({ status, overTarget }) => ({ status, overTarget })), [
    { status: "achieved", overTarget: 250 },
    { status: "late", overTarget: 0 },
    { status: "running", overTarget: 0 },
  ]);
  assert.equal(context.evidenceCatalog.find((item) => item.id === "savings_total_contributions")?.value.replace(/\s/g, ""), "Rp1.550");
  assert.equal(context.evidenceCatalog.find((item) => item.id === "goal_1_over_target")?.value.replace(/\s/g, ""), "Rp250");
  assert.equal(context.evidenceCatalog.some((item) => item.label.includes("pengeluaran") && item.id.startsWith("goal_")), false);
});

test("no transactions and no goals produce explicit zero facts without recommendations", () => {
  const context = buildFinancialAnalysisContext([], [], getReportPeriod("month", "2026-12-24"));
  assert.equal(context.transactionCount, 0);
  assert.equal(context.savings.goalCount, 0);
  assert.equal(context.savings.totalContributions, 0n);
  assert.deepEqual(context.financialOverview, { income: 0, expense: 0, balance: 0 });
  assert.deepEqual(context.evidenceCatalog.map(({ id }) => id), [
    "period_start", "period_end", "transaction_count", "income_total", "expense_total", "net_total",
    "savings_goal_count", "savings_total_contributions", "month_0",
  ]);
});
