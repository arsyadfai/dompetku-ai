import { listTransactions } from "@/lib/db";

export async function POST() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: "GEMINI_API_KEY belum dikonfigurasi. Ringkasan angka tetap tersedia di halaman analis." }, { status: 503 });
  const transactions = listTransactions();
  const totals = { income: 0, expense: 0 };
  const categories = new Map<string, number>();
  const monthly = new Map<string, { income: number; expense: number }>();
  for (const t of transactions) { totals[t.type] += t.amount; const m = monthly.get(t.date.slice(0, 7)) ?? { income: 0, expense: 0 }; m[t.type] += t.amount; monthly.set(t.date.slice(0, 7), m); if (t.type === "expense") categories.set(t.category, (categories.get(t.category) ?? 0) + t.amount); }
  const summary = { count: transactions.length, totals, monthly: [...monthly.entries()].sort(), expenseByCategory: [...categories.entries()].sort((a,b)=>b[1]-a[1]) };
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ system_instruction: { parts: [{ text: "You are a careful finance analyst. Analyze only the supplied real transaction summary. Do not invent numbers or infer missing context. State observations and practical next steps in Indonesian. If data is insufficient, say so. Keep it concise and do not make promises." }] }, contents: [{ parts: [{ text: `Analisis ringkasan transaksi berikut. Gunakan angka hanya dari data ini.\n${JSON.stringify(summary)}` }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 500 } }) });
    if (!response.ok) return Response.json({ error: "Gemini tidak dapat dihubungi saat ini." }, { status: 502 });
    const result = await response.json();
    const analysis = result.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("");
    return typeof analysis === "string" && analysis ? Response.json({ analysis }) : Response.json({ error: "Gemini tidak menghasilkan analisis." }, { status: 502 });
  } catch { return Response.json({ error: "Koneksi ke Gemini gagal." }, { status: 502 }); }
}
