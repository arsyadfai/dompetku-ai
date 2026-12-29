import { isDemoOnly, demoResponse, demoWriteBlocked } from "@/lib/deployment-mode";
import { demoTransactionPayload } from "@/lib/demo-data";
import { validTransaction } from "@/lib/validation";
import { assertTransactionWriteIsSafe, FinancialPrecisionError, getTransactionReadPayload } from "@/lib/financial-precision";
import {
  createOwnedTransaction,
  deleteOwnedTransaction,
  listOwnedTransactions,
  transactionReadPayload,
  updateOwnedTransaction,
} from "@/lib/supabase/financial-data";
import { financialErrorResponse, privateJson, resolveFinancialBackend } from "@/lib/supabase/financial-request";

export async function GET() {
  if (isDemoOnly()) return demoResponse(demoTransactionPayload());
  const backend = await resolveFinancialBackend();
  if (backend.kind === "unavailable") return backend.response;
  if (backend.kind === "supabase") {
    try {
      const transactions = await listOwnedTransactions(backend.session.client, backend.session.userId);
      return privateJson(transactionReadPayload(transactions));
    } catch (error) {
      return financialErrorResponse(error, "Transaksi belum dapat dimuat.");
    }
  }

  try {
    const { db } = await import("@/lib/db");
    return privateJson(getTransactionReadPayload(db));
  } catch (error) {
    if (error instanceof FinancialPrecisionError) return privateJson({ error: error.message }, 422);
    return privateJson({ error: "Transaksi belum dapat dimuat." }, 500);
  }
}

export async function POST(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const backend = await resolveFinancialBackend();
  if (backend.kind === "unavailable") return backend.response;

  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return privateJson({ error: "Invalid JSON" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body) || !validTransaction(body, undefined, backend.kind === "supabase")) {
    return privateJson({ error: "Periksa kembali data transaksi dan pastikan tanggal tidak melewati hari ini." }, 400);
  }

  const input = {
    type: body.type as "income" | "expense",
    amount: body.amount as number,
    category: body.category as string,
    description: (body.description as string).trim(),
    date: body.date as string,
  };
  if (backend.kind === "supabase") {
    try {
      if (body.wallet_id != null && (typeof body.wallet_id !== "number" || !Number.isSafeInteger(body.wallet_id) || body.wallet_id < 1)) return privateJson({ error: "Dompet tidak valid." }, 400);
      return privateJson(await createOwnedTransaction(backend.session.client, { ...input, wallet_id: body.wallet_id as number | null | undefined }), 201);
    } catch (error) {
      return financialErrorResponse(error, "Transaksi tidak dapat disimpan.");
    }
  }

  try {
    const { db } = await import("@/lib/db");
    assertTransactionWriteIsSafe(db, input);
    const result = db.prepare("INSERT INTO transactions(type,amount,category,description,date) VALUES(?,?,?,?,?)")
      .run(input.type, input.amount, input.category, input.description, input.date);
    return privateJson({ id: Number(result.lastInsertRowid) }, 201);
  } catch (error) {
    if (error instanceof FinancialPrecisionError) return privateJson({ error: error.message }, 422);
    return privateJson({ error: "Transaksi tidak dapat disimpan." }, 500);
  }
}

export async function PUT(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const backend = await resolveFinancialBackend();
  if (backend.kind === "unavailable") return backend.response;

  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return privateJson({ error: "Invalid JSON" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body) || !Number.isSafeInteger(body.id) || !validTransaction(body, undefined, backend.kind === "supabase")) {
    return privateJson({ error: "Periksa kembali data transaksi dan pastikan tanggal tidak melewati hari ini." }, 400);
  }
  const id = body.id as number;
  const input = {
    type: body.type as "income" | "expense",
    amount: body.amount as number,
    category: body.category as string,
    description: (body.description as string).trim(),
    date: body.date as string,
  };

  if (backend.kind === "supabase") {
    try {
      if (body.wallet_id != null && (typeof body.wallet_id !== "number" || !Number.isSafeInteger(body.wallet_id) || body.wallet_id < 1)) return privateJson({ error: "Dompet tidak valid." }, 400);
      const updated = await updateOwnedTransaction(backend.session.client, backend.session.userId, id, { ...input, ...(body.wallet_id !== undefined ? {wallet_id:body.wallet_id as number | null}: {}) });
      return updated ? privateJson({ ok: true }) : privateJson({ error: "Transaksi tidak ditemukan." }, 404);
    } catch (error) {
      return financialErrorResponse(error, "Transaksi tidak dapat diperbarui.");
    }
  }

  try {
    const { db } = await import("@/lib/db");
    assertTransactionWriteIsSafe(db, input, id);
    const result = db.prepare("UPDATE transactions SET type=?,amount=?,category=?,description=?,date=? WHERE id=?")
      .run(input.type, input.amount, input.category, input.description, input.date, id);
    return result.changes ? privateJson({ ok: true }) : privateJson({ error: "Transaksi tidak ditemukan." }, 404);
  } catch (error) {
    if (error instanceof FinancialPrecisionError) return privateJson({ error: error.message }, 422);
    return privateJson({ error: "Transaksi tidak dapat diperbarui." }, 500);
  }
}

export async function DELETE(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const backend = await resolveFinancialBackend();
  if (backend.kind === "unavailable") return backend.response;

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) return privateJson({ error: "ID tidak valid." }, 400);
  if (backend.kind === "supabase") {
    try {
      const deleted = await deleteOwnedTransaction(backend.session.client, backend.session.userId, id);
      return deleted ? privateJson({ ok: true }) : privateJson({ error: "Transaksi tidak ditemukan." }, 404);
    } catch (error) {
      return financialErrorResponse(error, "Transaksi tidak dapat dihapus.");
    }
  }

  const { db } = await import("@/lib/db");
  const result = db.prepare("DELETE FROM transactions WHERE id=?").run(id);
  return result.changes ? privateJson({ ok: true }) : privateJson({ error: "Transaksi tidak ditemukan." }, 404);
}
