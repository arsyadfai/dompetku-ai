import assert from "node:assert/strict";
import test from "node:test";
import { createLocalFinancialReport, isFinancialReport, parseGeminiReportResponse } from "./financial-report.ts";

const facts = [
  { id: "income_total", label: "Total pemasukan", value: "Rp10.000" },
  { id: "category_0", label: "Pengeluaran · Makanan", value: "Rp4.000" },
];
const overview = { income: 10000, expense: 4000, balance: 6000 };
const modelReport = {
  summary: "Arus kas tercatat positif. Pengeluaran terbesar berada pada kategori makanan.",
  findings: [{ title: "Pengeluaran makanan tertinggi", explanation: "Kategori makanan menyerap bagian pengeluaran terbesar.", evidenceIds: ["category_0"] }],
  recommendations: [{ title: "Tinjau belanja makanan", explanation: "Periksa kembali transaksi pada kategori ini.", reason: "Kategori tersebut memiliki total pengeluaran tertinggi.", evidenceIds: ["category_0"] }],
  limitations: ["Analisis hanya memakai transaksi yang tersimpan."],
};

function response(text, finishReason = "STOP") {
  return { candidates: [{ finishReason, content: { parts: [{ text }] } }] };
}

test("accepts structured JSON and inserts server-calculated financial overview and evidence", () => {
  const result = parseGeminiReportResponse(response(JSON.stringify({
    ...modelReport,
    financialOverview: { income: 1, expense: 2, balance: -1 },
  })), facts, overview);

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.report.financialOverview, overview);
    assert.deepEqual(result.report.findings[0]?.evidence, [{ label: facts[1].label, value: facts[1].value }]);
    assert.equal("financialOverview" in result.report, true);
    assert.equal(isFinancialReport(result.report), true);
  }
});

test("rejects invalid JSON", () => {
  assert.deepEqual(parseGeminiReportResponse(response('{"summary":'), facts, overview), {
    ok: false,
    reason: "invalid_json",
  });
});

test("rejects empty output", () => {
  assert.deepEqual(parseGeminiReportResponse(response("   "), facts, overview), {
    ok: false,
    reason: "empty",
  });
});

test("joins split JSON text parts into one structured response", () => {
  const text = JSON.stringify(modelReport);
  const middle = Math.floor(text.length / 2);
  const splitResponse = { candidates: [{ finishReason: "STOP", content: { parts: [{ text: text.slice(0, middle) }, { text: text.slice(middle) }] } }] };
  assert.equal(parseGeminiReportResponse(splitResponse, facts, overview).ok, true);
});

test("rejects output truncated by the token limit even when it looks like JSON", () => {
  assert.deepEqual(parseGeminiReportResponse(response(JSON.stringify(modelReport), "MAX_TOKENS"), facts, overview), {
    ok: false,
    reason: "truncated",
  });
});

test("rejects unfinished candidates and unsupported evidence references", () => {
  assert.equal(parseGeminiReportResponse(response(JSON.stringify(modelReport), "SAFETY"), facts, overview).ok, false);
  const unsupported = { ...modelReport, recommendations: [{ ...modelReport.recommendations[0], evidenceIds: ["unknown"] }] };
  assert.deepEqual(parseGeminiReportResponse(response(JSON.stringify(unsupported)), facts, overview), {
    ok: false,
    reason: "invalid_structure",
  });
});

test("rejects numeric claims in model prose so factual figures stay server-owned", () => {
  const unsupported = { ...modelReport, summary: "Pengeluaran naik 20 persen." };
  assert.equal(parseGeminiReportResponse(response(JSON.stringify(unsupported)), facts, overview).ok, false);
});

test("creates a local fallback from transaction data without inventing recommendations", () => {
  const report = createLocalFinancialReport([
    { type: "income", amount: 10000, category: "Penjualan" },
    { type: "expense", amount: 4000, category: "Makanan" },
  ]);

  assert.deepEqual(report.financialOverview, { income: 10000, expense: 4000, balance: 6000 });
  assert.match(report.findings[0]?.evidence[0]?.value ?? "", /4\.000/);
  assert.deepEqual(report.recommendations, []);
});

test("accepts server-owned local counts and custom category names with digits", () => {
  const report = createLocalFinancialReport([
    { type: "income", amount: 1500000, category: "Gaji" },
    { type: "expense", amount: 75000, category: "Belanja 24/7" },
    { type: "expense", amount: 10000, category: "Transportasi" },
  ]);
  assert.equal(isFinancialReport(JSON.parse(JSON.stringify(report)), "local"), true);
  assert.equal(isFinancialReport(report, "gemini"), false);
  assert.equal(isFinancialReport(createLocalFinancialReport([]), "local"), true);
  assert.equal(isFinancialReport({...report,financialOverview:{...report.financialOverview,balance:123}}, "local"), false);
  assert.equal(isFinancialReport({...report,findings:[{...report.findings[0],evidence:[]}]}, "local"), false);
  assert.equal(isFinancialReport({...report,summary:""}, "local"), false);
});
