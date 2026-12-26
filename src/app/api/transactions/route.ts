import { isDemoOnly, demoResponse, demoWriteBlocked } from "@/lib/deployment-mode";
import { demoTransactionPayload } from "@/lib/demo-data";
import { validTransaction } from "@/lib/validation";
import { assertTransactionWriteIsSafe, FinancialPrecisionError, getTransactionReadPayload } from "@/lib/financial-precision";
export async function GET() {
  if (isDemoOnly()) return demoResponse(demoTransactionPayload());
  const { db } = await import("@/lib/db");
  try { return Response.json(getTransactionReadPayload(db)); }
  catch (error) {
    if (error instanceof FinancialPrecisionError) return Response.json({ error: error.message }, { status: 422 });
    throw error;
  }
}
export async function POST(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const { db } = await import("@/lib/db");
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!validTransaction(body)) return Response.json({ error: "Periksa kembali data transaksi dan pastikan tanggal tidak melewati hari ini." }, { status: 400 });
  try { assertTransactionWriteIsSafe(db, { type: body.type as "income" | "expense", amount: body.amount as number }); }
  catch (error) {
    if (error instanceof FinancialPrecisionError) return Response.json({ error: error.message }, { status: 422 });
    throw error;
  }
  const result = db.prepare("INSERT INTO transactions(type,amount,category,description,date) VALUES(?,?,?,?,?)").run(body.type, body.amount, body.category, (body.description as string).trim(), body.date);
  return Response.json({ id: Number(result.lastInsertRowid) }, { status: 201 });
}
export async function PUT(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const { db } = await import("@/lib/db");
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!Number.isInteger(body.id) || !validTransaction(body)) return Response.json({ error: "Periksa kembali data transaksi dan pastikan tanggal tidak melewati hari ini." }, { status: 400 });
  try { assertTransactionWriteIsSafe(db, { type: body.type as "income" | "expense", amount: body.amount as number }, body.id as number); }
  catch (error) {
    if (error instanceof FinancialPrecisionError) return Response.json({ error: error.message }, { status: 422 });
    throw error;
  }
  const result = db.prepare("UPDATE transactions SET type=?,amount=?,category=?,description=?,date=? WHERE id=?").run(body.type, body.amount, body.category, (body.description as string).trim(), body.date, body.id);
  return result.changes ? Response.json({ ok: true }) : Response.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
}
export async function DELETE(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const { db } = await import("@/lib/db");
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) return Response.json({ error: "ID tidak valid." }, { status: 400 });
  const result = db.prepare("DELETE FROM transactions WHERE id=?").run(id);
  return result.changes ? Response.json({ ok: true }) : Response.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
}
