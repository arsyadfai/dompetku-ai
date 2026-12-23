import { db } from "@/lib/db";
import { jsonBody, validAmount, validDate } from "@/lib/validation";

export async function POST(request: Request) {
  const b=await jsonBody(request);
  if(!b||!Number.isSafeInteger(b.goalId)||Number(b.goalId)<1||!validAmount(b.amount)||!validDate(b.date)||typeof b.note!=="string"||b.note.trim().length>120) return Response.json({error:"Periksa nominal, tanggal, dan keterangan kontribusi."},{status:400});
  const goal=db.prepare("SELECT id FROM savings_goals WHERE id=?").get(b.goalId);
  if(!goal)return Response.json({error:"Target tidak ditemukan."},{status:404});
  const r=db.prepare("INSERT INTO savings_contributions(goal_id,amount,date,note) VALUES(?,?,?,?)").run(b.goalId,b.amount,b.date,b.note.trim());
  return Response.json({id:Number(r.lastInsertRowid)},{status:201});
}
export async function DELETE(request: Request) {
  const id=Number(new URL(request.url).searchParams.get("id")); if(!Number.isSafeInteger(id)||id<1)return Response.json({error:"ID tidak valid."},{status:400});
  const r=db.prepare("DELETE FROM savings_contributions WHERE id=?").run(id); return r.changes?Response.json({ok:true}):Response.json({error:"Kontribusi tidak ditemukan."},{status:404});
}
