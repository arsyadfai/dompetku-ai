import { isDemoOnly, demoResponse } from "@/lib/deployment-mode";
import { demoFinancialReport } from "@/lib/demo-data";
import { buildFinancialAnalysisContext, type AnalysisRange } from "@/lib/financial-analysis.mjs";
import { listSavingsGoalSummaries } from "@/lib/savings-goals";
import { createLocalFinancialReport } from "@/lib/financial-report";
import { applyGuidance, enrichLocalReport, geminiGuidanceEnabled, geminiTipsAvailable, getGuidance, getSavedGuidance } from "@/lib/gemini-guidance";
import { FinancialPrecisionError } from "@/lib/financial-precision";
import { getReportPeriod } from "@/lib/financial-periods.mjs";
import { jakartaToday, jsonBody } from "@/lib/validation";
import { listOwnedBudgets, listOwnedGoals, listOwnedTransactions } from "@/lib/supabase/financial-data";
import { financialErrorResponse, privateJson, resolveFinancialBackend } from "@/lib/supabase/financial-request";

const allowedRanges: AnalysisRange[] = ["month", "previous", "3", "6", "year"];

export async function POST(request: Request) {
  const body = await jsonBody(request);
  const range = body?.range ?? "month";
  const useGemini = body?.mode === "gemini";
  if (body?.mode !== undefined && body.mode !== "local" && !useGemini) return Response.json({error:"Mode analisis tidak valid."},{status:400});
  if (typeof range !== "string" || !allowedRanges.includes(range as AnalysisRange)) {
    return Response.json({ error: "Periode analisis tidak valid." }, { status: 400 });
  }

  const today = jakartaToday();
  const period = getReportPeriod(range as AnalysisRange, today);
  if (isDemoOnly()) return useGemini ? demoResponse({error:"Saran Gemini tidak tersedia pada demo publik."},403) : demoResponse({ report: demoFinancialReport(range as AnalysisRange, today), source: "local", demoOnly: true });

  try {
    const backend = await resolveFinancialBackend();
    if (backend.kind === "unavailable") return backend.response;

    let transactions: Array<{ id?: number; type: "income" | "expense"; amount: number; category: string; description?: string; date: string }>;
    let goals: ReturnType<typeof listSavingsGoalSummaries>;
    if (backend.kind === "supabase") {
      [transactions, { goals }] = await Promise.all([
        listOwnedTransactions(backend.session.client, backend.session.userId, { start: period.startDate, end: period.endDate }),
        listOwnedGoals(backend.session.client, backend.session.userId, today),
      ]);
    } else {
      const { db, listTransactions } = await import("@/lib/db");
      transactions = listTransactions();
      goals = listSavingsGoalSummaries(db, today);
    }

    const context = buildFinancialAnalysisContext(transactions, goals, period);
    const periodTransactions = transactions.filter((transaction) => transaction.date >= period.startDate && transaction.date <= period.endDate);
    // All account-specific evidence is calculated locally. Gemini receives only a fixed generic prompt.
    const baseReport = createLocalFinancialReport(periodTransactions);
    const priorityGoal=goals.filter(g=>g.status!=="achieved"&&g.saved<g.targetAmount).sort((a,b)=>Number(b.status==="late")-Number(a.status==="late")||a.targetDate.localeCompare(b.targetDate))[0];
    const goalSummary={count:goals.length,completed:goals.filter(g=>g.status==="achieved").length,priority:priorityGoal};
    // Budget snapshot is for the last month in the selected period only, clearly labelled.
    const month=period.endDate.slice(0,7);
    const budgets=backend.kind==="supabase"?await listOwnedBudgets(backend.session.client,backend.session.userId,month):[];
    const spentByCategory=new Map<string,number>();
    for(const t of periodTransactions)if(t.type==="expense"&&t.date.startsWith(month))spentByCategory.set(t.category,(spentByCategory.get(t.category)??0)+t.amount);
    const budgetUsage=budgets.map(b=>({category:b.category,limit:b.amount,used:spentByCategory.get(b.category)??0}));
    const highest=budgetUsage.sort((a,b)=>b.used/b.limit-a.used/a.limit)[0];
    const report=enrichLocalReport(baseReport,context.transactionCount,goalSummary,{month,count:budgets.length,over:budgetUsage.filter(b=>b.used>b.limit).length,highest},context.expenseByCategory[0]);
    if (context.transactionCount === 0 && report.findings.length !== 0) {
      return privateJson({ error: "Analisis periode kosong tidak konsisten." }, 500);
    }
        if(useGemini&&context.transactionCount>0){
      if(backend.kind!=="supabase"||!geminiTipsAvailable())return privateJson({report,source:"local",warning:"Gemini belum diaktifkan pada mode ini. Insight lokal tetap tersedia."});
      const saved=getSavedGuidance();
      // Generic advice is reusable without sending any user-specific data.
      if(saved&&(saved.fresh||!geminiGuidanceEnabled()))return privateJson({report:applyGuidance(report,saved.tips,goalSummary),source:"gemini-guidance-cached"});
      if(!geminiGuidanceEnabled())return privateJson({report,source:"local",warning:"Saran Gemini tersimpan belum tersedia. Insight lokal tetap tersedia."});
      const tips=await getGuidance(process.env.GEMINI_API_KEY!);
      if(!tips&&saved)return privateJson({report:applyGuidance(report,saved.tips,goalSummary),source:"gemini-guidance-cached"});
      if(!tips)return privateJson({report,source:"local",warning:"Gemini belum tersedia atau kuota habis. Insight lokal tetap tersedia."});
      return privateJson({report:applyGuidance(report,tips,goalSummary),source:"gemini-guidance"});
    }
    return privateJson({ report, source: "local" });
  } catch (error) {
    if (error instanceof FinancialPrecisionError) return privateJson({ error: error.message }, 422);
    return financialErrorResponse(error, "Analisis belum dapat dibuat.");
  }
}
