import assert from "node:assert/strict";
import test from "node:test";
import { readKeysetPages, transactionReadPayload } from "./supabase/financial-data-core.ts";

test("keyset paging uses a deterministic ID watermark across pages", async () => {
  const rows = Array.from({ length: 7 }, (_, index) => ({ id: index + 1, amount: index + 10 }));
  const observed = [];
  const result = await readKeysetPages({
    pageSize: 3,
    readMaximum: async () => ({ data: { id: "7" }, error: null }),
    readPage: async (afterId, maximumId, limit) => {
      observed.push({ afterId, maximumId, limit });
      return { data: rows.filter((row) => row.id > afterId && row.id <= maximumId).slice(0, limit), error: null };
    },
  });
  assert.deepEqual(result.map((row) => row.id), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(observed.map((page) => page.afterId), [0, 3, 6]);
  assert.ok(observed.every((page) => page.maximumId === 7));
});

test("transaction response keeps rows and marks only an unsafe aggregate unavailable", () => {
  const transactions = [
    { id: 1, type: "income", amount: Number.MAX_SAFE_INTEGER, category: "Gaji", description: "", date: "2026-12-01" },
    { id: 2, type: "income", amount: 1, category: "Lainnya", description: "", date: "2026-12-02" },
    { id: 3, type: "expense", amount: 450, category: "Makan", description: "", date: "2026-12-02" },
  ];
  const payload = transactionReadPayload(transactions);
  assert.equal(payload.transactions.length, 3);
  assert.equal(payload.totals.income.value, null);
  assert.match(payload.totals.income.error, /batas presisi/);
  assert.deepEqual(payload.totals.expense, { value: 450, error: null });
});

test("normal financial aggregates retain the existing response shape", () => {
  const payload = transactionReadPayload([
    { id: 1, type: "income", amount: 1200, category: "Gaji", description: "", date: "2026-12-01" },
    { id: 2, type: "expense", amount: 300, category: "Makan", description: "", date: "2026-12-02" },
  ]);
  assert.deepEqual(payload.totals, {
    income: { value: 1200, error: null },
    expense: { value: 300, error: null },
  });
});

test("a Supabase page error fails closed instead of returning a partial aggregate input", async () => {
  await assert.rejects(readKeysetPages({
    pageSize: 2,
    readMaximum: async () => ({ data: { id: 4 }, error: null }),
    readPage: async () => ({ data: null, error: { code: "42501" } }),
  }), { name: "FinancialDataApiError", status: 401 });
});
