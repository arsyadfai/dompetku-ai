export type FinancialOverview = {
  income: number;
  expense: number;
  balance: number;
};

export type ReportEvidence = {
  label: string;
  value: string;
};

export type FinancialFinding = {
  title: string;
  explanation: string;
  evidence: ReportEvidence[];
};

export type FinancialRecommendation = {
  title: string;
  explanation: string;
  reason: string;
  evidence: ReportEvidence[];
};

export type FinancialReport = {
  summary: string;
  financialOverview: FinancialOverview;
  findings: FinancialFinding[];
  recommendations: FinancialRecommendation[];
  limitations: string[];
};

export type EvidenceFact = ReportEvidence & { id: string };

type ParseFailure = "incomplete" | "truncated" | "empty" | "invalid_json" | "invalid_structure";
export type ReportParseResult =
  | { ok: true; report: FinancialReport }
  | { ok: false; reason: ParseFailure };

type LocalTransaction = {
  type: "income" | "expense";
  amount: number;
  category: string;
};

const MAX_FINDINGS = 5;
const MAX_RECOMMENDATIONS = 5;
const MAX_EVIDENCE_PER_ITEM = 3;
const markdownSyntax = /(^|\n)\s{0,3}(?:#{1,6}\s|[-*+]\s|>\s)|\*\*|__|`/m;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isReportText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength &&
    !/[\d]/.test(value) && !markdownSyntax.test(value);
}

function resolveEvidence(value: unknown, facts: EvidenceFact[]): ReportEvidence[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_EVIDENCE_PER_ITEM) return null;
  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  const resolved: ReportEvidence[] = [];

  for (const id of value) {
    if (typeof id !== "string") return null;
    const fact = byId.get(id);
    if (!fact) return null;
    if (!resolved.some((entry) => entry.label === fact.label && entry.value === fact.value)) {
      resolved.push({ label: fact.label, value: fact.value });
    }
  }

  return resolved;
}

function parseModelReport(value: unknown, facts: EvidenceFact[]): Omit<FinancialReport, "financialOverview"> | null {
  if (!isRecord(value) ||
      !isReportText(value.summary, 500) ||
      !Array.isArray(value.findings) || value.findings.length > MAX_FINDINGS ||
      !Array.isArray(value.recommendations) || value.recommendations.length > MAX_RECOMMENDATIONS ||
      !Array.isArray(value.limitations) || value.limitations.length < 1 || value.limitations.length > 3) return null;

  const findings: FinancialFinding[] = [];
  for (const item of value.findings) {
    if (!isRecord(item) || !isReportText(item.title, 90) || !isReportText(item.explanation, 320)) return null;
    const evidence = resolveEvidence(item.evidenceIds, facts);
    if (!evidence) return null;
    findings.push({ title: item.title.trim(), explanation: item.explanation.trim(), evidence });
  }

  const recommendations: FinancialRecommendation[] = [];
  for (const item of value.recommendations) {
    if (!isRecord(item) || !isReportText(item.title, 90) || !isReportText(item.explanation, 320) || !isReportText(item.reason, 240)) return null;
    const evidence = resolveEvidence(item.evidenceIds, facts);
    if (!evidence) return null;
    recommendations.push({ title: item.title.trim(), explanation: item.explanation.trim(), reason: item.reason.trim(), evidence });
  }

  const limitations: string[] = [];
  for (const limitation of value.limitations) {
    if (!isReportText(limitation, 220)) return null;
    limitations.push(limitation.trim());
  }

  return { summary: value.summary.trim(), findings, recommendations, limitations };
}

export function parseGeminiReportResponse(
  payload: unknown,
  facts: EvidenceFact[],
  financialOverview: FinancialOverview,
): ReportParseResult {
  if (!isRecord(payload) || !Array.isArray(payload.candidates) || payload.candidates.length === 0) {
    return { ok: false, reason: "empty" };
  }

  const candidate = payload.candidates[0];
  if (!isRecord(candidate)) return { ok: false, reason: "incomplete" };
  if (candidate.finishReason === "MAX_TOKENS") return { ok: false, reason: "truncated" };
  if (candidate.finishReason !== "STOP") return { ok: false, reason: "incomplete" };
  if (!isRecord(candidate.content) || !Array.isArray(candidate.content.parts)) {
    return { ok: false, reason: "empty" };
  }

  const parts = candidate.content.parts;
  if (parts.length === 0 || parts.some((part) => !isRecord(part) || typeof part.text !== "string")) {
    return { ok: false, reason: "empty" };
  }

  const text = parts.map((part) => (part as Record<string, string>).text).join("").trim();
  if (!text) return { ok: false, reason: "empty" };

  let decoded: unknown;
  try {
    decoded = JSON.parse(text);
  } catch {
    return { ok: false, reason: "invalid_json" };
  }

  const report = parseModelReport(decoded, facts);
  if (!report) return { ok: false, reason: "invalid_structure" };

  return {
    ok: true,
    report: {
      ...report,
      financialOverview: {
        income: financialOverview.income,
        expense: financialOverview.expense,
        balance: financialOverview.balance,
      },
    },
  };
}

export function isFinancialReport(value: unknown): value is FinancialReport {
  if (!isRecord(value) || !isRecord(value.financialOverview)) return false;
  const overview = value.financialOverview;
  if (![overview.income, overview.expense, overview.balance].every(Number.isSafeInteger)) return false;
  if (!Array.isArray(value.findings) || !Array.isArray(value.recommendations) || !Array.isArray(value.limitations)) return false;

  const facts = [
    { id: "report-evidence", label: "Bukti", value: "Tersedia" },
  ];
  const normalized = parseModelReport({
    summary: value.summary,
    findings: (value.findings as unknown[]).map((item) => isRecord(item)
      ? { title: item.title, explanation: item.explanation, evidenceIds: ["report-evidence"] }
      : item),
    recommendations: (value.recommendations as unknown[]).map((item) => isRecord(item)
      ? { title: item.title, explanation: item.explanation, reason: item.reason, evidenceIds: ["report-evidence"] }
      : item),
    limitations: value.limitations,
  }, facts);

  if (!normalized) return false;
  const hasValidEvidence = (items: unknown[]) => items.every((item) => isRecord(item) && Array.isArray(item.evidence) &&
    item.evidence.length > 0 && item.evidence.length <= MAX_EVIDENCE_PER_ITEM &&
    item.evidence.every((evidence) => isRecord(evidence) &&
      typeof evidence.label === "string" && evidence.label.length <= 100 &&
      typeof evidence.value === "string" && evidence.value.length <= 100));

  return hasValidEvidence(value.findings) && hasValidEvidence(value.recommendations);
}

function rupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);
}

export function createLocalFinancialReport(transactions: LocalTransaction[]): FinancialReport {
  const income = transactions.filter((transaction) => transaction.type === "income")
    .reduce((total, transaction) => total + transaction.amount, 0);
  const expense = transactions.filter((transaction) => transaction.type === "expense")
    .reduce((total, transaction) => total + transaction.amount, 0);
  const byCategory = new Map<string, number>();
  transactions.filter((transaction) => transaction.type === "expense").forEach((transaction) => {
    byCategory.set(transaction.category, (byCategory.get(transaction.category) ?? 0) + transaction.amount);
  });
  const largest = [...byCategory].sort((a, b) => b[1] - a[1])[0];
  const balance = income - expense;

  return {
    summary: transactions.length === 0
      ? "Belum ada transaksi untuk diringkas. Catat pemasukan atau pengeluaran agar analisis dapat dimulai."
      : `Ringkasan mencakup ${transactions.length} transaksi tersimpan. Arus kas bersih saat ini ${balance >= 0 ? "positif" : "negatif"}.`,
    financialOverview: { income, expense, balance },
    findings: largest ? [{
      title: "Kategori pengeluaran terbesar",
      explanation: `${largest[0]} menjadi kategori dengan total pengeluaran tertinggi pada catatan yang tersedia.`,
      evidence: [{ label: `Pengeluaran · ${largest[0]}`, value: rupiah(largest[1]) }],
    }] : [],
    recommendations: [],
    limitations: ["Ringkasan lokal hanya memakai transaksi yang tersimpan dan tidak menambahkan konteks di luar data tersebut."],
  };
}
