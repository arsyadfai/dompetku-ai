import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import {
  assertTransactionWriteIsSafe,
  aggregateBudgetSpendingSafely,
  attachBudgetSpendingStatus,
  FinancialPrecisionError,
  getTransactionTotalsForRead,
  getTransactionReadPayload,
  getTransactionTotals,
  MAX_SAFE_RUPIAH,
  netCashFlow,
  readTransactionsWithoutAggregate,
  sumRupiahExactly,
  toSafeRupiahNumber,
} from "./financial-precision.ts";

function transactionDatabase() {
  const database = new DatabaseSync(":memory:");
  database.exec(`CREATE TABLE transactions (
    id INTEGER PRIMARY KEY,
    type TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount > 0),
    category TEXT NOT NULL DEFAULT 'Lainnya',
    description TEXT NOT NULL DEFAULT '',
    date TEXT NOT NULL DEFAULT '2026-12-24'
  )`);
  return database;
}

test("exact rupiah sum accepts the maximum safe aggregate", () => {
  const sum = sumRupiahExactly([MAX_SAFE_RUPIAH - 1n, 1n]);
  assert.equal(sum, MAX_SAFE_RUPIAH);
  assert.equal(toSafeRupiahNumber(sum), Number.MAX_SAFE_INTEGER);
});

test("aggregate above Number.MAX_SAFE_INTEGER is rejected explicitly", () => {
  assert.throws(() => toSafeRupiahNumber(MAX_SAFE_RUPIAH + 1n), FinancialPrecisionError);
});

test("SQLite integer reads preserve exact aggregate values and avoid SUM overflow", () => {
  const database = transactionDatabase();
  try {
    database.prepare("INSERT INTO transactions(type,amount) VALUES(?,?)").run("expense", Number.MAX_SAFE_INTEGER);
    database.prepare("INSERT INTO transactions(type,amount) VALUES(?,?)").run("expense", 1);
    assert.throws(() => getTransactionTotals(database), FinancialPrecisionError);
  } finally {
    database.close();
  }
});

test("large SQLite INTEGER aggregates fail with the app precision error, not SQLite SUM overflow", () => {
  const database = transactionDatabase();
  try {
    database.prepare("INSERT INTO transactions(type,amount) VALUES(?,?)").run("income", 5_000_000_000_000_000n);
    database.prepare("INSERT INTO transactions(type,amount) VALUES(?,?)").run("income", 5_000_000_000_000_000n);
    assert.throws(() => getTransactionTotals(database), FinancialPrecisionError);
  } finally {
    database.close();
  }
});

test("transaction list remains readable when one type aggregate overflows", () => {
  const database = transactionDatabase();
  try {
    database.prepare("INSERT INTO transactions(type,amount,description) VALUES(?,?,?)").run("expense", Number.MAX_SAFE_INTEGER, "Large but safe row");
    database.prepare("INSERT INTO transactions(type,amount,description) VALUES(?,?,?)").run("expense", 1, "Overflowing aggregate row");
    database.prepare("INSERT INTO transactions(type,amount,description) VALUES(?,?,?)").run("income", 500, "Unaffected income");

    const rows = readTransactionsWithoutAggregate(database);
    const totals = getTransactionTotalsForRead(database);
    const payload = getTransactionReadPayload(database);

    assert.equal(rows.length, 3);
    assert.equal(rows.find((row) => row.description === "Large but safe row")?.amount, Number.MAX_SAFE_INTEGER);
    assert.deepEqual(totals.income, { value: 500, error: null });
    assert.equal(totals.expense.value, null);
    assert.match(totals.expense.error ?? "", /batas presisi/);
    assert.equal(payload.transactions.length, 3);
    assert.equal(payload.totals.expense.value, null);
  } finally {
    database.close();
  }
});

test("budget overflow is isolated to the affected category and safe categories remain numeric", () => {
  const spending = aggregateBudgetSpendingSafely([
    { type: "expense", amount: Number.MAX_SAFE_INTEGER, category: "Makanan", date: "2026-12-01" },
    { type: "expense", amount: 1, category: "Makanan", date: "2026-12-02" },
    { type: "expense", amount: 900, category: "Tagihan", date: "2026-12-03" },
    { type: "expense", amount: 800, category: "Tagihan", date: "2026-11-30" },
    { type: "income", amount: Number.MAX_SAFE_INTEGER, category: "Makanan", date: "2026-12-04" },
  ], "2026-12");

  assert.equal(spending.get("Makanan")?.value, null);
  assert.match(spending.get("Makanan")?.error ?? "", /batas presisi/);
  assert.deepEqual(spending.get("Tagihan"), { value: 900, error: null });
  assert.equal(spending.has("TidakAda"), false);
  assert.deepEqual(attachBudgetSpendingStatus([
    { id: 1, category: "Makanan", amount: 100, month: "2026-12" },
    { id: 2, category: "Tagihan", amount: 2_000, month: "2026-12" },
  ], spending), [
    { id: 1, category: "Makanan", amount: 100, month: "2026-12", spent: null, spendingError: spending.get("Makanan")?.error },
    { id: 2, category: "Tagihan", amount: 2_000, month: "2026-12", spent: 900, spendingError: null },
  ]);
});

test("normal transaction and budget aggregates remain numeric", () => {
  const database = transactionDatabase();
  try {
    database.prepare("INSERT INTO transactions(type,amount,category,description) VALUES(?,?,?,?)").run("income", 10_000, "Gaji", "Normal income");
    database.prepare("INSERT INTO transactions(type,amount,category,description) VALUES(?,?,?,?)").run("expense", 2_500, "Makanan", "Normal expense");
    const payload = getTransactionReadPayload(database);
    assert.deepEqual(getTransactionTotalsForRead(database), {
      income: { value: 10_000, error: null },
      expense: { value: 2_500, error: null },
    });
    assert.equal(payload.transactions.length, 2);
    assert.equal(payload.totals.expense.value, 2_500);
    assert.deepEqual(aggregateBudgetSpendingSafely(readTransactionsWithoutAggregate(database), "2026-12").get("Makanan"), { value: 2_500, error: null });
  } finally {
    database.close();
  }
});

test("transaction writes are allowed at the boundary and rejected when the type aggregate would exceed it", () => {
  const database = transactionDatabase();
  try {
    database.prepare("INSERT INTO transactions(type,amount) VALUES(?,?)").run("income", Number.MAX_SAFE_INTEGER - 10);
    assert.doesNotThrow(() => assertTransactionWriteIsSafe(database, { type: "income", amount: 10 }));
    assert.throws(() => assertTransactionWriteIsSafe(database, { type: "income", amount: 11 }), FinancialPrecisionError);
    assert.doesNotThrow(() => assertTransactionWriteIsSafe(database, { type: "expense", amount: Number.MAX_SAFE_INTEGER }));
  } finally {
    database.close();
  }
});

test("net cash flow remains exact at the safe boundary", () => {
  assert.equal(netCashFlow(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER - 2), 2);
  assert.equal(netCashFlow(10_000, 4_000), 6_000);
});
