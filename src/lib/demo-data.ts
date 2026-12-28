import { computeWalletBalances, type Wallet, type Transfer } from "./wallet-model.ts";
import { aggregateBudgetSpendingSafely, attachBudgetSpendingStatus, sumRupiahSafely } from "./financial-precision.ts";
import { getReportPeriod, monthKeysEndingAt } from "./financial-periods.mjs";
import { createLocalFinancialReport } from "./financial-report.ts";
import { formatGoalProgressPercent, getSavingsGoalStatus, type SavingsGoalSummary } from "./savings-goals.ts";
import { jakartaToday } from "./validation.ts";

type DemoTransaction = {
  id: number;
  type: "income" | "expense";
  amount: number;
  category: string;
  description: string;
  date: string;
};
type ReportRange = "month" | "previous" | "3" | "6" | "year";

function monthFromToday(today: string, offset: number) {
  const [year, month] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7);
}

/** Deterministic, fictional transactions. No database, no user-provided data. */
export function demoTransactions(today = jakartaToday()): DemoTransaction[] {
  const currentMonth = today.slice(0, 7);
  const rows: DemoTransaction[] = [];
  monthKeysEndingAt(currentMonth, 6).forEach((month, index) => {
    const entries: Array<[number, DemoTransaction["type"], number, string, string]> = [
      [1, "income", 6_500_000 + index * 100_000, "Gaji", "Gaji bulanan"],
      [2, "expense", 1_800_000, "Tagihan", "Sewa tempat tinggal"],
      [4, "expense", 340_000 + index * 25_000, "Makanan", "Belanja bahan makanan"],
      [6, "expense", 180_000 + index * 15_000, "Transportasi", "Transportasi harian"],
      [9, "income", [450_000, 700_000, 400_000, 950_000, 650_000, 1_200_000][index], "Lainnya", "Pendapatan freelance"],
      [12, "expense", 280_000 + index * 35_000, "Makanan", "Makan dan kopi"],
      [15, "expense", 350_000, "Tagihan", "Listrik dan internet"],
      [19, "expense", 230_000 + index * 30_000, "Lainnya", "Kebutuhan rumah"],
      [23, "expense", 140_000 + index * 10_000, "Transportasi", "Bahan bakar"],
    ];
    entries.forEach(([day,type,amount,category,description], row) => {
      const date = month + "-" + String(day).padStart(2,"0");
      if (date <= today) rows.push({id: index*100+row+1,type,amount,category,description,date});
    });
  });
  return rows.sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
}

export function demoTransactionPayload(today = jakartaToday()) {
  const transactions = demoTransactions(today).map(t=>({...t,wallet_id:demoWalletId(t)}));
  return {
    demoOnly: true,
    transactions,
    totals: {
      income: sumRupiahSafely(transactions.filter(t=>t.type==="income").map(t=>t.amount)),
      expense: sumRupiahSafely(transactions.filter(t=>t.type==="expense").map(t=>t.amount)),
    },
  };
}

export function demoBudgets(month: string, today = jakartaToday()) {
  const months = monthKeysEndingAt(today.slice(0,7),6);
  const index = months.indexOf(month);
  if (index<0) return [];
  const rows = [
    {id:index*10+1,category:"Makanan",amount:1_400_000,month},
    {id:index*10+2,category:"Tagihan",amount:2_300_000,month},
    {id:index*10+3,category:"Transportasi",amount:650_000,month},
    {id:index*10+4,category:"Lainnya",amount:600_000,month},
  ];
  return attachBudgetSpendingStatus(rows,aggregateBudgetSpendingSafely(demoTransactions(today),month));
}

export function demoSavings(today = jakartaToday()) {
  const contributions = [
    {id:1,goalId:1,amount:2_000_000,date:monthFromToday(today,-3)+"-05",note:"Setoran awal contoh"},
    {id:2,goalId:1,amount:1_500_000,date:monthFromToday(today,-2)+"-06",note:"Setoran bulanan contoh"},
    {id:3,goalId:1,amount:1_000_000,date:monthFromToday(today,-1)+"-08",note:"Setoran bulanan contoh"},
    {id:4,goalId:2,amount:1_000_000,date:monthFromToday(today,-2)+"-10",note:"Setoran awal contoh"},
    {id:5,goalId:2,amount:1_250_000,date:monthFromToday(today,-1)+"-12",note:"Setoran bulanan contoh"},
  ].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
  const goals: SavingsGoalSummary[] = [
    {id:1,name:"Dana darurat",targetAmount:15_000_000,targetDate:monthFromToday(today,6)+"-25"},
    {id:2,name:"Laptop baru",targetAmount:9_000_000,targetDate:monthFromToday(today,4)+"-25"},
  ].map(goal=>{
    const saved=contributions.filter(c=>c.goalId===goal.id).reduce((sum,c)=>sum+c.amount,0);
    const state={...goal,saved};
    return {...state,progressPercent:formatGoalProgressPercent(saved,goal.targetAmount),status:getSavingsGoalStatus(state,today),overTarget:Math.max(0,saved-goal.targetAmount)};
  }).sort((a,b)=>a.targetDate.localeCompare(b.targetDate)||a.id-b.id);
  return {goals,contributions};
}

export function demoFinancialReport(range: ReportRange,today = jakartaToday()) {
  const p=getReportPeriod(range,today);
  const rows=demoTransactions(today).filter(t=>t.date>=p.startDate&&t.date<=p.endDate);
  const base=createLocalFinancialReport(rows);
  return {
    ...base,
    summary: rows.length ? `Ringkasan transaksi fiktif menunjukkan arus kas bersih ${base.financialOverview.balance>=0?"positif":"negatif"} pada periode terpilih.` : "Belum ada transaksi contoh pada periode ini. Pilih periode lain untuk melihat ringkasan demo.",
    limitations:["Mode demo: ringkasan dihitung dari data fiktif secara lokal. Tidak ada permintaan ke Gemini atau akses database pribadi."],
  };
}

export const demoWalletId=(t:DemoTransaction)=>t.type==="income"||t.category==="Tagihan"||t.category==="Lainnya"?1:t.category==="Makanan"?2:3;
export function demoWalletPayload(today=jakartaToday()){
  const wallets:Omit<Wallet,"balance">[]=[{id:1,name:"Rekening contoh",kind:"bank",openingBalance:"2000000",archived:false},{id:2,name:"Tunai",kind:"cash",openingBalance:"6000000",archived:false},{id:3,name:"E-wallet",kind:"ewallet",openingBalance:"2200000",archived:false}];
  const transfers:Transfer[]=[{id:1,fromWalletId:1,toWalletId:2,amount:250000,date:today,note:"Tarik tunai contoh"}];
  const transactions=demoTransactions(today).map(t=>({...t,wallet_id:demoWalletId(t)}));
  return {...computeWalletBalances(wallets,transactions,transfers),transfers,categories:[],demoOnly:true};
}
