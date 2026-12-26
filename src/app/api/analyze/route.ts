import { isDemoOnly, demoResponse } from "@/lib/deployment-mode";
import { demoFinancialReport } from "@/lib/demo-data";
import { buildFinancialAnalysisContext, type AnalysisRange } from "@/lib/financial-analysis.mjs";
import { listSavingsGoalSummaries } from "@/lib/savings-goals";
import { createLocalFinancialReport, parseGeminiReportResponse } from "@/lib/financial-report";
import { FinancialPrecisionError } from "@/lib/financial-precision";
import { getReportPeriod } from "@/lib/financial-periods.mjs";
import { jakartaToday, jsonBody } from "@/lib/validation";

const MAX_ERROR_BODY_BYTES = 8_192;
const MAX_LOG_MESSAGE_LENGTH = 240;

async function readLimitedBody(response: Response) {
  if (!response.body) return { text: "", truncated: false };

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytesRead = 0;
  let truncated = false;

  try {
    while (bytesRead < MAX_ERROR_BODY_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;

      const bytesRemaining = MAX_ERROR_BODY_BYTES - bytesRead;
      const chunk = value.subarray(0, bytesRemaining);
      text += decoder.decode(chunk, { stream: true });
      bytesRead += chunk.byteLength;

      if (chunk.byteLength < value.byteLength) {
        truncated = true;
        await reader.cancel();
        break;
      }
    }

    text += decoder.decode();
    return { text, truncated: truncated || bytesRead === MAX_ERROR_BODY_BYTES };
  } finally {
    reader.releaseLock();
  }
}

function sanitizeLogValue(value: string, key: string) {
  let sanitized = value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]")
    .replace(/\b(?:AIza)[A-Za-z0-9_-]{20,}\b/g, "[REDACTED]")
    .replace(/\bAQ\.[A-Za-z0-9._-]{20,}\b/g, "[REDACTED]")
    .replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/(x-goog-api-key\s*[:=]\s*)[^\s,;]+/gi, "$1[REDACTED]");

  if (key.length >= 8) sanitized = sanitized.split(key).join("[REDACTED]");
  return sanitized.slice(0, MAX_LOG_MESSAGE_LENGTH);
}

function logNetworkFailure(error: unknown, key: string) {
  const errorName = error instanceof Error ? error.name : "UnknownError";
  const message = error instanceof Error ? error.message : "Gemini fetch failed before receiving a response.";
  console.error("[Gemini API] Request failed before an upstream response", {
    errorName: /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(errorName) ? errorName : "Error",
    message: sanitizeLogValue(message, key),
  });
}

function logUpstreamFailure(status: number, body: string, truncated: boolean, key: string) {
  let googleCode: string | number | null = null;
  let googleStatus: string | null = null;
  let googleMessage = "Google returned a non-JSON error response.";

  try {
    const payload: unknown = JSON.parse(body);
    if (payload && typeof payload === "object" && "error" in payload) {
      const error = payload.error;
      if (error && typeof error === "object") {
        const details = error as { code?: unknown; status?: unknown; message?: unknown };
        if (typeof details.code === "number") googleCode = details.code;
        else if (typeof details.code === "string") googleCode = sanitizeLogValue(details.code, key);
        if (typeof details.status === "string") googleStatus = sanitizeLogValue(details.status, key);
        if (typeof details.message === "string") googleMessage = details.message;
      }
    }
  } catch {
    // Do not log raw, malformed, or oversized provider response bodies.
  }

  console.error("[Gemini API] Upstream request rejected", {
    httpStatus: status,
    googleCode,
    googleStatus,
    message: sanitizeLogValue(googleMessage, key),
    bodyTruncated: truncated,
  });
}

const reportSchema = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING", description: "Kesimpulan utama dalam dua atau tiga kalimat pendek." },
    findings: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          title: { type: "STRING" },
          explanation: { type: "STRING" },
          evidenceIds: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["title", "explanation", "evidenceIds"],
      },
    },
    recommendations: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          title: { type: "STRING" },
          explanation: { type: "STRING" },
          reason: { type: "STRING" },
          evidenceIds: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["title", "explanation", "reason", "evidenceIds"],
      },
    },
    limitations: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["summary", "findings", "recommendations", "limitations"],
};

export async function POST(request: Request) {
  const body = await jsonBody(request);
  const allowedRanges: AnalysisRange[] = ["month", "previous", "3", "6", "year"];
  const range = body?.range ?? "month";
  if (typeof range !== "string" || !allowedRanges.includes(range as AnalysisRange)) {
    return Response.json({ error: "Periode analisis tidak valid." }, { status: 400 });
  }

  const today = jakartaToday();
  const period = getReportPeriod(range as AnalysisRange, today);
  if (isDemoOnly()) return demoResponse({ report: demoFinancialReport(range as AnalysisRange,today), source: "local", demoOnly: true });
  const { db, listTransactions } = await import("@/lib/db");
  let transactions;
  let goals;
  try {
    transactions = listTransactions();
    goals = listSavingsGoalSummaries(db, today);
  } catch (error) {
    if (error instanceof FinancialPrecisionError) return Response.json({ error: error.message }, { status: 422 });
    throw error;
  }

  const context = buildFinancialAnalysisContext(transactions, goals, period);
  if (context.transactionCount === 0) {
    return Response.json({ report: createLocalFinancialReport([]), source: "local" });
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: "GEMINI_API_KEY belum dikonfigurasi." }, { status: 503 });

  let response: Response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: "Anda analis keuangan pribadi yang cermat. Balas hanya JSON sesuai schema, tanpa Markdown atau teks di luar JSON. Gunakan bahasa Indonesia natural. Ringkasan harus dua atau tiga kalimat pendek. Jelaskan hanya fakta dan pola yang didukung data dalam periode terpilih. Angka sudah dihitung server; jangan menghitung ulang atau menulis angka, nominal, tanggal numerik, persentase, maupun saldo rekening aktual dalam teks laporan. Transaksi pemasukan/pengeluaran dan kontribusi tabungan adalah dua kelompok terpisah. Kontribusi tabungan adalah alokasi tabungan, bukan konsumsi atau pengeluaran, dan tidak mengubah arus kas bersih transaksi. Data target adalah snapshot saat analisis dibuat; gunakan status dan nominal dari evidence. Untuk setiap temuan dan rekomendasi, sertakan satu atau lebih evidenceIds yang tersedia. Jangan membuat transaksi, tren, anomali, sebab, atau rekomendasi yang tidak didukung bukti. Buat tiga sampai lima rekomendasi hanya jika bukti cukup; jika tidak, berikan lebih sedikit. Batasi penjelasan menjadi satu atau dua kalimat pendek." }],
        },
        contents: [{ parts: [{ text: `Buat laporan hanya untuk periode ${context.period.startDate} sampai ${context.period.endDate}. Uraikan arus kas transaksi dan keadaan target tabungan secara terpisah. Jangan menyebut kontribusi sebagai pengeluaran. Gunakan hanya evidenceIds yang tersedia.\n${JSON.stringify({ period: context.period, transactionSummary: { count: context.transactionCount, financialOverview: context.financialOverview, monthly: context.monthly, expenseByCategory: context.expenseByCategory }, savingsSnapshot: { goalCount: context.savings.goalCount, totalContributions: context.savings.totalContributions.toString(), goals: context.savings.goals }, evidenceCatalog: context.evidenceCatalog })}` }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 1_600,
          responseMimeType: "application/json",
          responseSchema: reportSchema,
        },
      }),
    });
  } catch (error) {
    logNetworkFailure(error, key);
    return Response.json({ error: "Koneksi ke Gemini gagal." }, { status: 502 });
  }

  if (!response.ok) {
    try {
      const upstreamBody = await readLimitedBody(response);
      logUpstreamFailure(response.status, upstreamBody.text, upstreamBody.truncated, key);
    } catch {
      console.error("[Gemini API] Upstream error response body could not be read", { httpStatus: response.status });
    }
    return Response.json({ error: "Gemini tidak dapat dihubungi saat ini." }, { status: 502 });
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    console.error("[Gemini API] Successful upstream response was not valid JSON");
    return Response.json({ error: "Respons Gemini tidak dapat dibaca." }, { status: 502 });
  }

  const parsed = parseGeminiReportResponse(payload, context.evidenceCatalog, context.financialOverview);
  if (!parsed.ok) {
    console.error("[Gemini API] Structured report rejected", { reason: parsed.reason });
    return Response.json({ error: "Analisis Gemini belum lengkap atau formatnya tidak valid." }, { status: 502 });
  }

  return Response.json({ report: parsed.report, source: "gemini" });
}
