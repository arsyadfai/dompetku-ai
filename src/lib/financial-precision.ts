import type { DatabaseSync } from "node:sqlite";

export const MAX_SAFE_RUPIAH = BigInt(Number.MAX_SAFE_INTEGER);

export class FinancialPrecisionError extends Error {
  constructor(message = "Akumulasi nominal melampaui batas presisi yang didukung aplikasi.") {
    super(message);
    this.name = "FinancialPrecisionError";
  }
}

export function toSafeRupiahNumber(value: bigint, label = "Akumulasi nominal"): number {
  if (value < -MAX_SAFE_RUPIAH || value > MAX_SAFE_RUPIAH) {
    throw new FinancialPrecisionError(`${label} melampaui batas presisi angka yang didukung aplikasi.`);
  }
  return Number(value);
}

export function netCashFlow(income: number, expense: number): number {
  if (!Number.isSafeInteger(income) || !Number.isSafeInteger(expense)) {
    throw new FinancialPrecisionError("Arus kas tidak dapat dihitung dari nominal yang tidak aman.");
  }
  return toSafeRupiahNumber(BigInt(income) - BigInt(expense), "Arus kas bersih");
}

export function sumRupiahExactly(values: Iterable<number | bigint>): bigint {
  let total = BigInt(0);
  for (const value of values) {
    if (typeof value === "number" && !Number.isSafeInteger(value)) {
      throw new FinancialPrecisionError("Nominal transaksi bukan integer rupiah yang aman.");
    }
    total += typeof value === "bigint" ? value : BigInt(value);
  }
  return total;
}

type TransactionAggregateDatabase = Pick<DatabaseSync, "prepare">;
type TransactionType = "income" | "expense";

export type TransactionReadRecord = {
  id: number;
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string;
};

export function readTransactionsWithoutAggregate(database: TransactionAggregateDatabase): TransactionReadRecord[] {
  const rows = database.prepare(`
    SELECT CAST(id AS TEXT) AS id,type,CAST(amount AS TEXT) AS amount,category,description,date
    FROM transactions ORDER BY date DESC,id DESC
  `).all() as Array<Omit<TransactionReadRecord, "id" | "amount"> & { id: string; amount: string }>;

  return rows.map((row) => {
    if (row.type !== "income" && row.type !== "expense") {
      throw new FinancialPrecisionError("Data transaksi tidak dapat dibaca dengan aman.");
    }
    const id = toSafeRupiahNumber(BigInt(row.id), "ID transaksi");
    const amount = toSafeRupiahNumber(BigInt(row.amount), "Nominal transaksi");
    if (id < 1 || amount <= 0) throw new FinancialPrecisionError("Data transaksi tidak dapat dibaca dengan aman.");
    return { ...row, id, amount };
  });
}

function getExactTransactionTotals(database: TransactionAggregateDatabase, excludingId?: number) {
  const statement = database.prepare(excludingId === undefined
    ? "SELECT type,amount FROM transactions"
    : "SELECT type,amount FROM transactions WHERE id<>?");
  statement.setReadBigInts(true);
  const rows = (excludingId === undefined ? statement.all() : statement.all(excludingId)) as Array<{ type: TransactionType; amount: bigint }>;
  const totals = { income: BigInt(0), expense: BigInt(0) };

  for (const row of rows) {
    if ((row.type !== "income" && row.type !== "expense") || row.amount <= BigInt(0)) {
      throw new FinancialPrecisionError("Data transaksi tidak dapat diagregasi dengan aman.");
    }
    totals[row.type] += row.amount;
  }

  return totals;
}

export type SafeRupiahAggregate = { value: number | null; error: string | null };

function safeAggregate(value: bigint, label: string): SafeRupiahAggregate {
  try {
    return { value: toSafeRupiahNumber(value, label), error: null };
  } catch (error) {
    if (error instanceof FinancialPrecisionError) return { value: null, error: error.message };
    throw error;
  }
}

export function getTransactionTotalsForRead(database: TransactionAggregateDatabase) {
  const totals = getExactTransactionTotals(database);
  return {
    income: safeAggregate(totals.income, "Total pemasukan"),
    expense: safeAggregate(totals.expense, "Total pengeluaran"),
  };
}

export function getTransactionReadPayload(database: TransactionAggregateDatabase) {
  return {
    transactions: readTransactionsWithoutAggregate(database),
    totals: getTransactionTotalsForRead(database),
  };
}

export function sumRupiahSafely(values: Iterable<number>): SafeRupiahAggregate {
  return safeAggregate(sumRupiahExactly(values), "Agregat nominal");
}

export function getTransactionTotals(database: TransactionAggregateDatabase, excludingId?: number) {
  const totals = getExactTransactionTotals(database, excludingId);
  toSafeRupiahNumber(totals.income, "Total pemasukan");
  toSafeRupiahNumber(totals.expense, "Total pengeluaran");
  return totals;
}

export function aggregateBudgetSpendingSafely(
  transactions: Iterable<{ type: TransactionType; amount: number; category: string; date: string }>,
  month: string,
): Map<string, SafeRupiahAggregate> {
  const totals = new Map<string, bigint>();
  for (const transaction of transactions) {
    if (transaction.type !== "expense" || transaction.date.slice(0, 7) !== month) continue;
    if (!Number.isSafeInteger(transaction.amount) || transaction.amount <= 0) {
      throw new FinancialPrecisionError("Nominal transaksi bukan integer rupiah yang aman.");
    }
    totals.set(transaction.category, (totals.get(transaction.category) ?? BigInt(0)) + BigInt(transaction.amount));
  }

  return new Map([...totals].map(([category, total]) => [category, safeAggregate(total, `Pemakaian anggaran kategori ${category}`)]));
}

export function aggregateExpenseCategoriesSafely(
  transactions: Iterable<{ type: TransactionType; amount: number; category: string; date: string }>,
  startDate: string,
  endDate: string,
): Map<string, SafeRupiahAggregate> {
  const totals = new Map<string, bigint>();
  for (const transaction of transactions) {
    if (transaction.type !== "expense" || transaction.date < startDate || transaction.date > endDate) continue;
    if (!Number.isSafeInteger(transaction.amount) || transaction.amount <= 0) {
      throw new FinancialPrecisionError("Nominal transaksi bukan integer rupiah yang aman.");
    }
    totals.set(transaction.category, (totals.get(transaction.category) ?? BigInt(0)) + BigInt(transaction.amount));
  }
  return new Map([...totals].map(([category, total]) => [category, safeAggregate(total, `Pengeluaran kategori ${category}`)]));
}

export function attachBudgetSpendingStatus<T extends { category: string }>(
  budgets: Iterable<T>,
  spending: Map<string, SafeRupiahAggregate>,
) {
  return [...budgets].map((budget) => {
    const aggregate = spending.get(budget.category) ?? { value: 0, error: null };
    return { ...budget, spent: aggregate.value, spendingError: aggregate.error };
  });
}

export function assertTransactionWriteIsSafe(
  database: TransactionAggregateDatabase,
  transaction: { type: TransactionType; amount: number },
  excludingId?: number,
) {
  if (!Number.isSafeInteger(transaction.amount) || transaction.amount <= 0) {
    throw new FinancialPrecisionError("Nominal transaksi bukan integer rupiah yang aman.");
  }
  const totals = getTransactionTotals(database, excludingId);
  toSafeRupiahNumber(totals[transaction.type] + BigInt(transaction.amount), "Total transaksi");
}

export function sumContributionAmounts(database: TransactionAggregateDatabase, goalId?: number, excludingId?: number): bigint {
  let query = "SELECT CAST(amount AS TEXT) AS amount FROM savings_contributions";
  const filters: string[] = [];
  const values: number[] = [];
  if (goalId !== undefined) {
    filters.push("goal_id=?");
    values.push(goalId);
  }
  if (excludingId !== undefined) {
    filters.push("id<>?");
    values.push(excludingId);
  }
  if (filters.length) query += ` WHERE ${filters.join(" AND ")}`;

  const rows = database.prepare(query).all(...values) as Array<{ amount: string }>;
  return sumRupiahExactly(rows.map((row) => BigInt(row.amount)));
}

export function assertContributionTotalIsSafe(
  database: TransactionAggregateDatabase,
  goalId: number,
  amount: number,
  excludingId?: number,
) {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new FinancialPrecisionError("Nominal kontribusi bukan integer rupiah yang aman.");
  }
  toSafeRupiahNumber(sumContributionAmounts(database, goalId, excludingId) + BigInt(amount), "Total kontribusi target");
}
