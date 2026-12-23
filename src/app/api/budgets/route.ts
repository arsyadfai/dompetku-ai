import { db } from "@/lib/db";
import { categories, jsonBody, validAmount, validMonth } from "@/lib/validation";

export async function GET(request: Request) {
  const month = new URL(request.url).searchParams.get("month");
  if (!validMonth(month)) return Response.json({ error: "Bulan tidak valid." }, { status: 400 });
  const rows = db.prepare(`SELECT b.id,b.category,b.amount,b.month,COALESCE(SUM(t.amount),0) AS spent
    FROM monthly_budgets b LEFT JOIN transactions t ON t.category=b.category AND t.type='expense' AND substr(t.date,1,7)=b.month
    WHERE b.month=? GROUP BY b.id ORDER BY b.category`).all(month);
  return Response.json(rows);
}
export async function POST(request: Request) {
  const b = await jsonBody(request);
  if (!b || typeof b.category !== "string" || !(categories as readonly string[]).includes(b.category) || !validAmount(b.amount) || !validMonth(b.month)) return Response.json({ error: "Periksa kategori, nominal, dan bulan anggaran." }, { status: 400 });
  try { const r = db.prepare("INSERT INTO monthly_budgets(category,amount,month) VALUES(?,?,?)").run(b.category,b.amount,b.month); return Response.json({id:Number(r.lastInsertRowid)},{status:201}); }
  catch { return Response.json({error:"Anggaran untuk kategori dan bulan ini sudah ada."},{status:409}); }
}
export async function PUT(request: Request) {
  const b = await jsonBody(request);
  if (!b || !Number.isSafeInteger(b.id) || typeof b.category !== "string" || !(categories as readonly string[]).includes(b.category) || !validAmount(b.amount) || !validMonth(b.month)) return Response.json({error:"Data anggaran tidak valid."},{status:400});
  try { const r=db.prepare("UPDATE monthly_budgets SET category=?,amount=?,month=? WHERE id=?").run(b.category,b.amount,b.month,b.id); return r.changes?Response.json({ok:true}):Response.json({error:"Anggaran tidak ditemukan."},{status:404}); }
  catch { return Response.json({error:"Anggaran kategori dan bulan tersebut sudah ada."},{status:409}); }
}
export async function DELETE(request: Request) {
  const id=Number(new URL(request.url).searchParams.get("id")); if(!Number.isSafeInteger(id)||id<1)return Response.json({error:"ID tidak valid."},{status:400});
  const r=db.prepare("DELETE FROM monthly_budgets WHERE id=?").run(id); return r.changes?Response.json({ok:true}):Response.json({error:"Anggaran tidak ditemukan."},{status:404});
}
