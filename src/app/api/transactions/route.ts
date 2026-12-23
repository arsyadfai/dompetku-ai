import { db, listTransactions } from "@/lib/db";

const categories = ["Penjualan", "Operasional", "Gaji", "Pemasaran", "Transportasi", "Makanan", "Tagihan", "Lainnya"];
function valid(body: Record<string, unknown>) {
  return (body.type === "income" || body.type === "expense") && Number.isSafeInteger(body.amount) && Number(body.amount) > 0 && typeof body.category === "string" && categories.includes(body.category) && typeof body.description === "string" && body.description.trim().length > 0 && body.description.length <= 160 && typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date) && !Number.isNaN(Date.parse(`${body.date}T00:00:00Z`)) && new Date(`${body.date}T00:00:00Z`).toISOString().slice(0,10) === body.date;
}
export async function GET() { return Response.json(listTransactions()); }
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!valid(body)) return Response.json({ error: "Periksa kembali data transaksi." }, { status: 400 });
  const result = db.prepare("INSERT INTO transactions(type,amount,category,description,date) VALUES(?,?,?,?,?)").run(body.type, body.amount, body.category, (body.description as string).trim(), body.date);
  return Response.json({ id: Number(result.lastInsertRowid) }, { status: 201 });
}
export async function PUT(request: Request) {
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!Number.isInteger(body.id) || !valid(body)) return Response.json({ error: "Periksa kembali data transaksi." }, { status: 400 });
  const result = db.prepare("UPDATE transactions SET type=?,amount=?,category=?,description=?,date=? WHERE id=?").run(body.type, body.amount, body.category, (body.description as string).trim(), body.date, body.id);
  return result.changes ? Response.json({ ok: true }) : Response.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
}
export async function DELETE(request: Request) {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) return Response.json({ error: "ID tidak valid." }, { status: 400 });
  const result = db.prepare("DELETE FROM transactions WHERE id=?").run(id);
  return result.changes ? Response.json({ ok: true }) : Response.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
}
