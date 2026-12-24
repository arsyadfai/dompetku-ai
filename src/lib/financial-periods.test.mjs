import assert from "node:assert/strict";
import test from "node:test";
import { aggregateMonthlyTransactions, aggregateMonthlyTransactionsSafely, getReportPeriod, monthKeysEndingAt } from "./financial-periods.mjs";

test("six-month window ends at the current month in January", () => {
  assert.deepEqual(monthKeysEndingAt("2026-01", 6), [
    "2025-08", "2025-09", "2025-10", "2025-11", "2025-12", "2026-01",
  ]);
});

test("six-month window ends at the current month in December", () => {
  assert.deepEqual(monthKeysEndingAt("2026-12", 6), [
    "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12",
  ]);
});

test("monthly aggregation retains zero months and only counts current-month data through today", () => {
  const totals = aggregateMonthlyTransactions([
    { type: "income", amount: 2500, date: "2026-12-01" },
    { type: "expense", amount: 700, date: "2026-12-24" },
    { type: "expense", amount: 900, date: "2026-12-25" },
  ], "2026-12-24");

  assert.equal(totals.length, 12);
  assert.deepEqual(totals.at(-1), { key: "2026-12", income: 2500, expense: 700 });
  assert.deepEqual(totals.at(-2), { key: "2026-11", income: 0, expense: 0 });
});

test("re-aggregation reflects transaction create, edit, and delete changes", () => {
  const base = [];
  const created = [...base, { type: "expense", amount: 400, date: "2026-12-20" }];
  assert.equal(aggregateMonthlyTransactions(created, "2026-12-24").at(-1)?.expense, 400);

  const edited = created.map((transaction) => ({ ...transaction, amount: 650 }));
  assert.equal(aggregateMonthlyTransactions(edited, "2026-12-24").at(-1)?.expense, 650);

  const deleted = edited.filter((transaction) => transaction.date !== "2026-12-20");
  assert.equal(aggregateMonthlyTransactions(deleted, "2026-12-24").at(-1)?.expense, 0);
});

test("selected report periods preserve exact month and year boundaries", () => {
  assert.deepEqual(getReportPeriod("month", "2026-12-24"), {
    range: "month",
    monthKeys: ["2026-12"],
    startDate: "2026-12-01",
    endDate: "2026-12-24",
  });
  assert.deepEqual(getReportPeriod("previous", "2026-01-15"), {
    range: "previous",
    monthKeys: ["2025-12"],
    startDate: "2025-12-01",
    endDate: "2025-12-31",
  });
  assert.deepEqual(getReportPeriod("3", "2026-01-15").monthKeys, ["2025-11", "2025-12", "2026-01"]);
  assert.deepEqual(getReportPeriod("year", "2026-01-15").monthKeys, ["2026-01"]);
});

test("monthly aggregation reports a selected month without transactions as zero", () => {
  assert.deepEqual(aggregateMonthlyTransactions([], "2026-12-24").at(-1), {
    key: "2026-12",
    income: 0,
    expense: 0,
  });
});

test("unsafe monthly totals are marked unavailable while the unaffected type remains exact", () => {
  const month = aggregateMonthlyTransactionsSafely([
    { type: "income", amount: Number.MAX_SAFE_INTEGER, date: "2026-12-01" },
    { type: "income", amount: 1, date: "2026-12-02" },
    { type: "expense", amount: 500, date: "2026-12-03" },
  ], "2026-12-24").at(-1);

  assert.equal(month?.income, null);
  assert.match(month?.incomeError ?? "", /batas presisi/);
  assert.equal(month?.expense, 500);
  assert.equal(month?.expenseError, null);
});
