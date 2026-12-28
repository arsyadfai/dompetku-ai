import { isDemoOnly, demoResponse, demoWriteBlocked } from "@/lib/deployment-mode";
import { demoBudgets } from "@/lib/demo-data";
import { categories, jsonBody, validAmount, validMonth } from "@/lib/validation"; import { validLabel } from "@/lib/wallet-model";
import { aggregateBudgetSpendingSafely, attachBudgetSpendingStatus, FinancialPrecisionError } from "@/lib/financial-precision";
import { resolveFinancialBackend, privateJson, financialErrorResponse } from "@/lib/supabase/financial-request";
import { createOwnedBudget, deleteOwnedBudget, ownedBudgetPayload, updateOwnedBudget } from "@/lib/supabase/financial-data";

export async function GET(request: Request) {
  const month = new URL(request.url).searchParams.get("month");
  if (!validMonth(month)) return Response.json({ error: "Bulan tidak valid." }, { status: 400 });
  if (isDemoOnly()) return demoResponse(demoBudgets(month));
  try {
    const backend = await resolveFinancialBackend();
    if (backend.kind === "unavailable") return backend.response;
    if (backend.kind === "supabase") {
      return privateJson(await ownedBudgetPayload(backend.session.client, backend.session.userId, month));
    }
    const { db, listTransactions } = await import("@/lib/db");
    const rows = db.prepare("SELECT id,category,amount,month FROM monthly_budgets WHERE month=? ORDER BY category").all(month) as Array<{ id: number; category: string; amount: number; month: string }>;
    const spentByCategory = aggregateBudgetSpendingSafely(listTransactions(), month);
    return privateJson(attachBudgetSpendingStatus(rows, spentByCategory));
  } catch (error) {
    if (error instanceof FinancialPrecisionError) return privateJson({ error: error.message }, { status: 422 });
    return financialErrorResponse(error);
  }
}

export async function POST(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const b = await jsonBody(request);
  if (!b || !validLabel(b.category) || !validAmount(b.amount) || !validMonth(b.month)) return Response.json({ error: "Periksa kategori, nominal, dan bulan anggaran." }, { status: 400 });
  try {
    const backend = await resolveFinancialBackend();
    if (backend.kind === "unavailable") return backend.response;
    if (backend.kind === "supabase") return privateJson(await createOwnedBudget(backend.session.client, { category: b.category, amount: b.amount, month: b.month }), { status: 201 });
    if (!(categories as readonly string[]).includes(b.category)) return privateJson({error:"Kategori tidak valid."},400);
    const { db } = await import("@/lib/db");
    try { const r = db.prepare("INSERT INTO monthly_budgets(category,amount,month) VALUES(?,?,?)").run(b.category,b.amount,b.month); return privateJson({ id: Number(r.lastInsertRowid) }, { status: 201 }); }
    catch { return privateJson({ error: "Anggaran untuk kategori dan bulan ini sudah ada." }, { status: 409 }); }
  } catch (error) { return financialErrorResponse(error); }
}

export async function PUT(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const b = await jsonBody(request);
  if (!b || !Number.isSafeInteger(b.id) || !validLabel(b.category) || !validAmount(b.amount) || !validMonth(b.month)) return Response.json({ error: "Data anggaran tidak valid." }, { status: 400 });
  try {
    const backend = await resolveFinancialBackend();
    if (backend.kind === "unavailable") return backend.response;
    if (backend.kind === "supabase") {
      const updated = await updateOwnedBudget(backend.session.client, backend.session.userId, b.id as number, { category: b.category, amount: b.amount, month: b.month });
      return updated ? privateJson({ ok: true }) : privateJson({ error: "Anggaran tidak ditemukan." }, { status: 404 });
    }
    if (!(categories as readonly string[]).includes(b.category)) return privateJson({error:"Kategori tidak valid."},400);
    const { db } = await import("@/lib/db");
    try { const r = db.prepare("UPDATE monthly_budgets SET category=?,amount=?,month=? WHERE id=?").run(b.category,b.amount,b.month,b.id); return r.changes ? privateJson({ ok: true }) : privateJson({ error: "Anggaran tidak ditemukan." }, { status: 404 }); }
    catch { return privateJson({ error: "Anggaran kategori dan bulan tersebut sudah ada." }, { status: 409 }); }
  } catch (error) { return financialErrorResponse(error); }
}

export async function DELETE(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) return Response.json({ error: "ID tidak valid." }, { status: 400 });
  try {
    const backend = await resolveFinancialBackend();
    if (backend.kind === "unavailable") return backend.response;
    if (backend.kind === "supabase") {
      const deleted = await deleteOwnedBudget(backend.session.client, backend.session.userId, id);
      return deleted ? privateJson({ ok: true }) : privateJson({ error: "Anggaran tidak ditemukan." }, { status: 404 });
    }
    const { db } = await import("@/lib/db");
    const r = db.prepare("DELETE FROM monthly_budgets WHERE id=?").run(id);
    return r.changes ? privateJson({ ok: true }) : privateJson({ error: "Anggaran tidak ditemukan." }, { status: 404 });
  } catch (error) { return financialErrorResponse(error); }
}
