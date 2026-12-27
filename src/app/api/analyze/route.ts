import { isDemoOnly, demoResponse } from "@/lib/deployment-mode";
import { demoFinancialReport } from "@/lib/demo-data";
import { buildFinancialAnalysisContext, type AnalysisRange } from "@/lib/financial-analysis.mjs";
import { listSavingsGoalSummaries } from "@/lib/savings-goals";
import { createLocalFinancialReport } from "@/lib/financial-report";
import { FinancialPrecisionError } from "@/lib/financial-precision";
import { getReportPeriod } from "@/lib/financial-periods.mjs";
import { jakartaToday, jsonBody } from "@/lib/validation";
import { listOwnedGoals, listOwnedTransactions } from "@/lib/supabase/financial-data";
import { financialErrorResponse, privateJson, resolveFinancialBackend } from "@/lib/supabase/financial-request";

const allowedRanges: AnalysisRange[] = ["month", "previous", "3", "6", "year"];

export async function POST(request: Request) {
  const body = await jsonBody(request);
  const range = body?.range ?? "month";
  if (typeof range !== "string" || !allowedRanges.includes(range as AnalysisRange)) {
    return Response.json({ error: "Periode analisis tidak valid." }, { status: 400 });
  }

  const today = jakartaToday();
  const period = getReportPeriod(range as AnalysisRange, today);
  if (isDemoOnly()) return demoResponse({ report: demoFinancialReport(range as AnalysisRange, today), source: "local", demoOnly: true });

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
    // Facts and narrative are generated locally. Real financial data is never sent to Gemini.
    const report = createLocalFinancialReport(periodTransactions);
    if (context.transactionCount === 0 && report.findings.length !== 0) {
      return privateJson({ error: "Analisis periode kosong tidak konsisten." }, 500);
    }
    return privateJson({ report, source: "local" });
  } catch (error) {
    if (error instanceof FinancialPrecisionError) return privateJson({ error: error.message }, 422);
    return financialErrorResponse(error, "Analisis belum dapat dibuat.");
  }
}
