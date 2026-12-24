/** @typedef {{ type: "income" | "expense", amount: number, date: string }} DatedTransaction */
/** @typedef {{ key: string, income: number, expense: number }} MonthlyTotals */
/** @typedef {{ key: string, income: number | null, expense: number | null, incomeError: string | null, expenseError: string | null }} SafeMonthlyTotals */

/** @param {string} currentMonth @param {number} count @returns {string[]} */
export function monthKeysEndingAt(currentMonth, count) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(currentMonth)) {
    throw new RangeError("currentMonth must use YYYY-MM format.");
  }
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError("count must be a positive integer.");
  }

  const [year, month] = currentMonth.split("-").map(Number);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - count + index, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

/** @param {DatedTransaction[]} transactions @param {string} today @returns {SafeMonthlyTotals[]} */
export function aggregateMonthlyTransactionsSafely(transactions, today) {
  const currentMonth = today.slice(0, 7);
  const keys = monthKeysEndingAt(currentMonth, 12);
  const totals = new Map(keys.map((key) => [key, { income: BigInt(0), expense: BigInt(0) }]));

  for (const transaction of transactions) {
    const key = transaction.date.slice(0, 7);
    const monthTotals = totals.get(key);
    if (!monthTotals || (key === currentMonth && transaction.date > today)) continue;
    if (!Number.isSafeInteger(transaction.amount) || transaction.amount <= 0) {
      throw new RangeError("Transaction amount must be a positive safe integer.");
    }
    monthTotals[transaction.type] += BigInt(transaction.amount);
  }

  return keys.map((key) => {
    const monthlyTotals = totals.get(key) ?? { income: BigInt(0), expense: BigInt(0) };
    const incomeSafe = monthlyTotals.income <= BigInt(Number.MAX_SAFE_INTEGER);
    const expenseSafe = monthlyTotals.expense <= BigInt(Number.MAX_SAFE_INTEGER);
    return {
      key,
      income: incomeSafe ? Number(monthlyTotals.income) : null,
      expense: expenseSafe ? Number(monthlyTotals.expense) : null,
      incomeError: incomeSafe ? null : "Total pemasukan bulan ini melampaui batas presisi angka yang didukung aplikasi.",
      expenseError: expenseSafe ? null : "Total pengeluaran bulan ini melampaui batas presisi angka yang didukung aplikasi.",
    };
  });
}

/** @param {DatedTransaction[]} transactions @param {string} today @returns {MonthlyTotals[]} */
export function aggregateMonthlyTransactions(transactions, today) {
  return aggregateMonthlyTransactionsSafely(transactions, today).map(({ key, income, expense, incomeError, expenseError }) => {
    if (income === null) throw new RangeError(incomeError ?? "Monthly income is unsafe.");
    if (expense === null) throw new RangeError(expenseError ?? "Monthly expense is unsafe.");
    return { key, income, expense };
  });
}

/** @typedef {"month" | "previous" | "3" | "6" | "year"} ReportRange */

/** @param {ReportRange} range @param {string} today */
export function getReportPeriod(range, today) {
  if (!/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(today) || Number.isNaN(Date.parse(`${today}T00:00:00Z`)) || new Date(`${today}T00:00:00Z`).toISOString().slice(0, 10) !== today) {
    throw new RangeError("today must use a valid YYYY-MM-DD date.");
  }

  const currentMonth = today.slice(0, 7);
  let monthKeys;
  if (range === "month") monthKeys = [currentMonth];
  else if (range === "previous") monthKeys = monthKeysEndingAt(currentMonth, 2).slice(0, 1);
  else if (range === "3") monthKeys = monthKeysEndingAt(currentMonth, 3);
  else if (range === "6") monthKeys = monthKeysEndingAt(currentMonth, 6);
  else if (range === "year") monthKeys = monthKeysEndingAt(currentMonth, 12).filter((key) => key.startsWith(`${today.slice(0, 4)}-`));
  else throw new RangeError("Unsupported report range.");

  const startDate = `${monthKeys[0]}-01`;
  let endDate = today;
  if (range === "previous") {
    const [year, month] = monthKeys[0].split("-").map(Number);
    endDate = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  }

  return { range, monthKeys, startDate, endDate };
}
