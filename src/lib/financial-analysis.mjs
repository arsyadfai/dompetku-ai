/** @typedef {"month" | "previous" | "3" | "6" | "year"} AnalysisRange */
/** @typedef {{ range: AnalysisRange, startDate: string, endDate: string, monthKeys: string[] }} AnalysisPeriod */
/** @typedef {{ type: "income" | "expense", amount: number, category: string, date: string }} AnalysisTransaction */
/** @typedef {{ id: number, name: string, targetAmount: number, targetDate: string, saved: number, progressPercent: string, status: "running" | "late" | "achieved", overTarget: number }} AnalysisGoal */

const maxSafeRupiah = BigInt(Number.MAX_SAFE_INTEGER);
const rupiah = (amount) => new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
}).format(amount);

function toSafeNumber(value, label) {
  if (value < -maxSafeRupiah || value > maxSafeRupiah) {
    throw new RangeError(`${label} melampaui batas presisi angka yang didukung aplikasi.`);
  }
  return Number(value);
}

/** @param {AnalysisTransaction[]} transactions @param {AnalysisGoal[]} goals @param {AnalysisPeriod} period */
export function buildFinancialAnalysisContext(transactions, goals, period) {
  const scopedTransactions = transactions.filter((transaction) => transaction.date >= period.startDate && transaction.date <= period.endDate);
  let incomeExact = 0n;
  let expenseExact = 0n;
  const monthlyExact = new Map(period.monthKeys.map((key) => [key, { income: 0n, expense: 0n }]));
  const categoriesExact = new Map();

  for (const transaction of scopedTransactions) {
    const amount = BigInt(transaction.amount);
    if (transaction.type === "income") {
      incomeExact += amount;
      const month = monthlyExact.get(transaction.date.slice(0, 7));
      if (month) month.income += amount;
    } else {
      expenseExact += amount;
      const month = monthlyExact.get(transaction.date.slice(0, 7));
      if (month) month.expense += amount;
      categoriesExact.set(transaction.category, (categoriesExact.get(transaction.category) ?? 0n) + amount);
    }
  }

  const income = toSafeNumber(incomeExact, "Total pemasukan periode AI");
  const expense = toSafeNumber(expenseExact, "Total pengeluaran periode AI");
  const balance = toSafeNumber(BigInt(income) - BigInt(expense), "Arus kas bersih periode AI");
  const monthly = period.monthKeys.map((key) => {
    const totals = monthlyExact.get(key) ?? { income: 0n, expense: 0n };
    return {
      key,
      income: toSafeNumber(totals.income, "Pemasukan bulanan AI"),
      expense: toSafeNumber(totals.expense, "Pengeluaran bulanan AI"),
    };
  });
  const expenseByCategory = [...categoriesExact.entries()]
    .map(([category, amount]) => ({ category, amount: toSafeNumber(amount, "Pengeluaran kategori AI") }))
    .sort((a, b) => b.amount - a.amount);
  const totalContributions = goals.reduce((total, goal) => total + BigInt(goal.saved), 0n);
  const financialOverview = { income, expense, balance };
  const evidenceCatalog = [
    { id: "period_start", label: "Awal periode analisis", value: period.startDate },
    { id: "period_end", label: "Akhir periode analisis", value: period.endDate },
    { id: "transaction_count", label: "Transaksi pada periode", value: String(scopedTransactions.length) },
    { id: "income_total", label: "Pemasukan pada periode", value: rupiah(income) },
    { id: "expense_total", label: "Pengeluaran pada periode", value: rupiah(expense) },
    { id: "net_total", label: "Arus kas bersih pada periode", value: rupiah(balance) },
    { id: "savings_goal_count", label: "Jumlah target tabungan", value: String(goals.length) },
    { id: "savings_total_contributions", label: "Total kontribusi tabungan tersimpan", value: rupiah(totalContributions) },
  ];

  expenseByCategory.forEach(({ category, amount }, index) => {
    evidenceCatalog.push({ id: `category_${index}`, label: `Pengeluaran kategori · ${category}`, value: rupiah(amount) });
  });
  monthly.forEach((totals, index) => {
    evidenceCatalog.push({
      id: `month_${index}`,
      label: `Arus kas · ${totals.key}`,
      value: `Pemasukan ${rupiah(totals.income)} · pengeluaran ${rupiah(totals.expense)}`,
    });
  });
  goals.forEach((goal) => {
    evidenceCatalog.push(
      { id: `goal_${goal.id}_saved`, label: `Kontribusi tersimpan · ${goal.name}`, value: rupiah(goal.saved) },
      { id: `goal_${goal.id}_target`, label: `Nominal target · ${goal.name}`, value: rupiah(goal.targetAmount) },
      { id: `goal_${goal.id}_progress`, label: `Progres target · ${goal.name}`, value: goal.progressPercent },
      { id: `goal_${goal.id}_status`, label: `Status target · ${goal.name}`, value: goal.status },
    );
    if (goal.overTarget > 0) {
      evidenceCatalog.push({ id: `goal_${goal.id}_over_target`, label: `Kelebihan target · ${goal.name}`, value: rupiah(goal.overTarget) });
    }
  });

  return {
    period,
    transactionCount: scopedTransactions.length,
    financialOverview,
    monthly,
    expenseByCategory,
    savings: { goalCount: goals.length, totalContributions, goals },
    evidenceCatalog,
  };
}
