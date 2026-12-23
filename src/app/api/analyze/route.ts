import { listTransactions } from "@/lib/db";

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

export async function POST() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: "GEMINI_API_KEY belum dikonfigurasi. Ringkasan angka tetap tersedia di halaman analis." }, { status: 503 });
  const transactions = listTransactions();
  const totals = { income: 0, expense: 0 };
  const categories = new Map<string, number>();
  const monthly = new Map<string, { income: number; expense: number }>();
  for (const t of transactions) { totals[t.type] += t.amount; const m = monthly.get(t.date.slice(0, 7)) ?? { income: 0, expense: 0 }; m[t.type] += t.amount; monthly.set(t.date.slice(0, 7), m); if (t.type === "expense") categories.set(t.category, (categories.get(t.category) ?? 0) + t.amount); }
  const summary = { count: transactions.length, totals, monthly: [...monthly.entries()].sort(), expenseByCategory: [...categories.entries()].sort((a,b)=>b[1]-a[1]) };
  let response: Response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(key)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ system_instruction: { parts: [{ text: "You are a careful finance analyst. Analyze only the supplied real transaction summary. Do not invent numbers or infer missing context. State observations and practical next steps in Indonesian. If data is insufficient, say so. Keep it concise and do not make promises." }] }, contents: [{ parts: [{ text: `Analisis ringkasan transaksi berikut. Gunakan angka hanya dari data ini.\n${JSON.stringify(summary)}` }] }], generationConfig: { maxOutputTokens: 500 } }) });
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

  try {
    const result = await response.json();
    const analysis = result.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("");
    return typeof analysis === "string" && analysis ? Response.json({ analysis }) : Response.json({ error: "Gemini tidak menghasilkan analisis." }, { status: 502 });
  } catch {
    console.error("[Gemini API] Successful upstream response could not be parsed as JSON");
    return Response.json({ error: "Koneksi ke Gemini gagal." }, { status: 502 });
  }
}
