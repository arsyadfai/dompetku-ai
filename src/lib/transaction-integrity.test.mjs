import assert from "node:assert/strict";
import test from "node:test";
import { jakartaToday, validTransaction } from "./validation.ts";
import { aggregateBudgetSpending } from "./budget-periods.mjs";

const baseTransaction = (date) => ({
  type: "expense",
  amount: 250_000,
  category: "Makanan",
  description: "Belanja",
  date,
});

test("transaction API validation accepts Jakarta today and yesterday, rejects future and invalid dates", () => {
  assert.equal(validTransaction(baseTransaction("2026-12-24"), "2026-12-24"), true);
  assert.equal(validTransaction(baseTransaction("2026-12-23"), "2026-12-24"), true);
  assert.equal(validTransaction(baseTransaction("2026-12-25"), "2026-12-24"), false);
  assert.equal(validTransaction(baseTransaction("2026-02-30"), "2026-12-24"), false);
  assert.equal(validTransaction(baseTransaction("2026-2-03"), "2026-12-24"), false);
});

test("Jakarta date is derived from the specified timezone at a UTC day boundary", () => {
  assert.equal(jakartaToday(new Date("2026-12-31T17:30:00.000Z")), "2027-01-01");
});

test("budget spending aggregates only expenses in the requested month and category", () => {
  const totals = aggregateBudgetSpending([
    { type: "expense", amount: 250_000, category: "Makanan", date: "2026-12-10" },
    { type: "expense", amount: 100_000, category: "Makanan", date: "2026-12-24" },
    { type: "expense", amount: 75_000, category: "Tagihan", date: "2026-12-15" },
    { type: "income", amount: 500_000, category: "Makanan", date: "2026-12-20" },
    { type: "expense", amount: 900_000, category: "Makanan", date: "2026-11-30" },
  ], "2026-12");

  assert.deepEqual(Object.fromEntries(totals), { Makanan: 350_000, Tagihan: 75_000 });
});

test("editing an expense amount updates its budget category total", () => {
  const edited = [{ type: "expense", amount: 400_000, category: "Makanan", date: "2026-12-20" }];
  assert.equal(aggregateBudgetSpending(edited, "2026-12").get("Makanan"), 400_000);

  edited[0].amount = 650_000;
  assert.equal(aggregateBudgetSpending(edited, "2026-12").get("Makanan"), 650_000);
});

test("editing category moves spending between budget categories", () => {
  const edited = [{ type: "expense", amount: 400_000, category: "Makanan", date: "2026-12-20" }];
  edited[0].category = "Tagihan";

  const totals = aggregateBudgetSpending(edited, "2026-12");
  assert.equal(totals.has("Makanan"), false);
  assert.equal(totals.get("Tagihan"), 400_000);
});

test("editing type to income removes the amount from budget spending", () => {
  const edited = [{ type: "income", amount: 400_000, category: "Makanan", date: "2026-12-20" }];
  assert.equal(aggregateBudgetSpending(edited, "2026-12").size, 0);
});

test("editing date moves spending to the newly selected month", () => {
  const edited = [{ type: "expense", amount: 400_000, category: "Makanan", date: "2026-12-20" }];
  edited[0].date = "2027-01-02";

  assert.equal(aggregateBudgetSpending(edited, "2026-12").size, 0);
  assert.equal(aggregateBudgetSpending(edited, "2027-01").get("Makanan"), 400_000);
});

test("deleting a transaction removes it from budget spending", () => {
  const remaining = [
    { type: "expense", amount: 400_000, category: "Makanan", date: "2026-12-20" },
    { type: "expense", amount: 100_000, category: "Makanan", date: "2026-12-21" },
  ].slice(1);

  assert.equal(aggregateBudgetSpending(remaining, "2026-12").get("Makanan"), 100_000);
});
