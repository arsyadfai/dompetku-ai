/** @typedef {{ type: "income" | "expense", amount: number, date: string }} DatedTransaction */
/** @typedef {{ key: string, income: number, expense: number }} MonthlyTotals */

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

/** @param {DatedTransaction[]} transactions @param {string} today @returns {MonthlyTotals[]} */
export function aggregateMonthlyTransactions(transactions, today) {
  const currentMonth = today.slice(0, 7);
  const keys = monthKeysEndingAt(currentMonth, 12);
  const totals = new Map(keys.map((key) => [key, { income: 0, expense: 0 }]));

  for (const transaction of transactions) {
    const key = transaction.date.slice(0, 7);
    const monthTotals = totals.get(key);
    if (!monthTotals || (key === currentMonth && transaction.date > today)) continue;
    monthTotals[transaction.type] += transaction.amount;
  }

  return keys.map((key) => {
    const monthlyTotals = totals.get(key);
    return { key, income: monthlyTotals?.income ?? 0, expense: monthlyTotals?.expense ?? 0 };
  });
}
