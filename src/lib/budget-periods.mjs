/** @typedef {{ type: "income" | "expense", amount: number, category: string, date: string }} BudgetTransaction */

/** @param {BudgetTransaction[]} transactions @param {string} month @returns {Map<string, number>} */
export function aggregateBudgetSpending(transactions, month) {
  const totals = new Map();

  for (const transaction of transactions) {
    if (transaction.type !== "expense" || transaction.date.slice(0, 7) !== month) continue;
    totals.set(transaction.category, (totals.get(transaction.category) ?? 0) + transaction.amount);
  }

  return totals;
}
