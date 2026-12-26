import { isDemoOnly, demoResponse, demoWriteBlocked } from "@/lib/deployment-mode";
import { demoSavings } from "@/lib/demo-data";
import { jakartaToday, jsonBody, validAmount, validDate } from "@/lib/validation";
import { listSavingsGoalSummaries } from "@/lib/savings-goals";
import { FinancialPrecisionError } from "@/lib/financial-precision";

export async function GET() {
  if (isDemoOnly()) return demoResponse(demoSavings());
  const { db } = await import("@/lib/db");
  let goals: ReturnType<typeof listSavingsGoalSummaries>;
  try { goals = listSavingsGoalSummaries(db, jakartaToday()); }
  catch(error) {
    if(error instanceof FinancialPrecisionError)return Response.json({error:error.message},{status:422});
    throw error;
  }
  const contributions = db.prepare("SELECT id,goal_id AS goalId,amount,date,note FROM savings_contributions ORDER BY date DESC,id DESC").all();
  return Response.json({ goals, contributions });
}
export async function POST(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const { db } = await import("@/lib/db");
  const b=await jsonBody(request); if(!b||typeof b.name!=="string"||!b.name.trim()||b.name.trim().length>80||!validAmount(b.targetAmount)||!validDate(b.targetDate)) return Response.json({error:"Periksa nama, nominal target, dan tanggal."},{status:400});
  const r=db.prepare("INSERT INTO savings_goals(name,target_amount,target_date) VALUES(?,?,?)").run(b.name.trim(),b.targetAmount,b.targetDate); return Response.json({id:Number(r.lastInsertRowid)},{status:201});
}
export async function PUT(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const { db } = await import("@/lib/db");
  const b=await jsonBody(request); if(!b||!Number.isSafeInteger(b.id)||typeof b.name!=="string"||!b.name.trim()||b.name.trim().length>80||!validAmount(b.targetAmount)||!validDate(b.targetDate))return Response.json({error:"Data target tabungan tidak valid."},{status:400});
  const r=db.prepare("UPDATE savings_goals SET name=?,target_amount=?,target_date=? WHERE id=?").run(b.name.trim(),b.targetAmount,b.targetDate,b.id); return r.changes?Response.json({ok:true}):Response.json({error:"Target tidak ditemukan."},{status:404});
}
export async function DELETE(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const { db } = await import("@/lib/db");
  const id=Number(new URL(request.url).searchParams.get("id")); if(!Number.isSafeInteger(id)||id<1)return Response.json({error:"ID tidak valid."},{status:400});
  const r=db.prepare("DELETE FROM savings_goals WHERE id=?").run(id); return r.changes?Response.json({ok:true}):Response.json({error:"Target tidak ditemukan."},{status:404});
}
