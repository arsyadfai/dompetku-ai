import { isDemoOnly, demoWriteBlocked } from "@/lib/deployment-mode";
import { jsonBody, validAmount, validDate } from "@/lib/validation";
import { assertContributionTotalIsSafe, FinancialPrecisionError } from "@/lib/financial-precision";
import { updateSavingsContribution } from "@/lib/savings-goals";
import { resolveFinancialBackend, privateJson, financialErrorResponse } from "@/lib/supabase/financial-request";
import { createOwnedContribution, deleteOwnedContribution, updateOwnedContribution } from "@/lib/supabase/financial-data";

export async function POST(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const b=await jsonBody(request);
  if(!b||!Number.isSafeInteger(b.goalId)||Number(b.goalId)<1||!validAmount(b.amount)||!validDate(b.date)||typeof b.note!=="string"||b.note.trim().length>120) return Response.json({error:"Periksa nominal, tanggal, dan keterangan kontribusi."},{status:400});
  try {
  const backend=await resolveFinancialBackend(); if(backend.kind==="unavailable")return backend.response;
  if(backend.kind==="supabase")return privateJson(await createOwnedContribution(backend.session.client,backend.session.userId,{goalId:b.goalId as number,amount:b.amount as number,date:b.date,note:b.note.trim()}),{status:201});
  const { db } = await import("@/lib/db");
  const goal=db.prepare("SELECT id FROM savings_goals WHERE id=?").get(b.goalId);
  if(!goal)return Response.json({error:"Target tidak ditemukan."},{status:404});
  try { assertContributionTotalIsSafe(db,b.goalId as number,b.amount as number); }
  catch(error) {
    if(error instanceof FinancialPrecisionError)return Response.json({error:error.message},{status:422});
    throw error;
  }
  const r=db.prepare("INSERT INTO savings_contributions(goal_id,amount,date,note) VALUES(?,?,?,?)").run(b.goalId,b.amount,b.date,b.note.trim());
  return privateJson({id:Number(r.lastInsertRowid)},{status:201});
  } catch(error) { return financialErrorResponse(error); }
}
export async function PUT(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const b=await jsonBody(request);
  if(!b||!Number.isSafeInteger(b.id)||Number(b.id)<1||!Number.isSafeInteger(b.goalId)||Number(b.goalId)<1||!validAmount(b.amount)||!validDate(b.date)||typeof b.note!=="string"||b.note.trim().length>120) return Response.json({error:"Periksa ID target, nominal, tanggal, dan keterangan kontribusi."},{status:400});
  try {
  const backend=await resolveFinancialBackend(); if(backend.kind==="unavailable")return backend.response;
  if(backend.kind==="supabase") { const updated=await updateOwnedContribution(backend.session.client,backend.session.userId,{id:b.id as number,goalId:b.goalId as number,amount:b.amount as number,date:b.date,note:b.note.trim()}); return updated?privateJson({ok:true}):privateJson({error:"Kontribusi tidak ditemukan pada target tersebut."},{status:404}); }
  const { db } = await import("@/lib/db");
  try { assertContributionTotalIsSafe(db,b.goalId as number,b.amount as number,b.id as number); }
  catch(error) {
    if(error instanceof FinancialPrecisionError)return Response.json({error:error.message},{status:422});
    throw error;
  }
  const updated=updateSavingsContribution(db,{id:b.id as number,goalId:b.goalId as number,amount:b.amount as number,date:b.date as string,note:b.note.trim()});
  return updated?privateJson({ok:true}):privateJson({error:"Kontribusi tidak ditemukan pada target tersebut."},{status:404});
  } catch(error) { return financialErrorResponse(error); }
}
export async function DELETE(request: Request) {
  if (isDemoOnly()) return demoWriteBlocked();
  const id=Number(new URL(request.url).searchParams.get("id")); if(!Number.isSafeInteger(id)||id<1)return Response.json({error:"ID tidak valid."},{status:400});
  try { const backend=await resolveFinancialBackend(); if(backend.kind==="unavailable")return backend.response; if(backend.kind==="supabase"){const deleted=await deleteOwnedContribution(backend.session.client,backend.session.userId,id);return deleted?privateJson({ok:true}):privateJson({error:"Kontribusi tidak ditemukan."},{status:404});} const {db}=await import("@/lib/db"); const r=db.prepare("DELETE FROM savings_contributions WHERE id=?").run(id); return r.changes?privateJson({ok:true}):privateJson({error:"Kontribusi tidak ditemukan."},{status:404}); } catch(error) { return financialErrorResponse(error); }
}
