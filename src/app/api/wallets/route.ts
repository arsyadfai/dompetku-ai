import { demoResponse, demoWriteBlocked, isDemoOnly } from "@/lib/deployment-mode";
import { demoWalletPayload } from "@/lib/demo-data";
import { resolveFinancialBackend, privateJson, financialErrorResponse } from "@/lib/supabase/financial-request";
import { safeInteger, throwQueryError, readKeysetPages, FinancialDataApiError } from "@/lib/supabase/financial-data-core";
import { jsonBody, validAmount, validTransactionDate } from "@/lib/validation";
import { categoryColors, exactInteger, reservedCategory, validId, validLabel, validOpening, walletKinds, type WalletPayload, type Transfer, type CustomCategory } from "@/lib/wallet-model";
import type { SupabaseClient } from "@supabase/supabase-js";

type Row=Record<string,unknown>&{id:unknown};
async function rows(client:SupabaseClient,userId:string,table:"wallet_transfers"|"user_categories") {
  const data=await readKeysetPages<Row>({
    readMaximum:()=>client.from(table).select("id").eq("user_id",userId).order("id",{ascending:false}).limit(1).maybeSingle(),
    readPage:(after,maximum,limit)=>client.from(table).select("*").eq("user_id",userId).gt("id",after).lte("id",maximum).order("id").limit(limit),
  });
  if(data.some(r=>r.user_id!==userId))throw new FinancialDataApiError("Data pemilik tidak cocok dengan sesi.",500);
  return data;
}
const unsupported=()=>privateJson({error:"Dompet dan kategori tersedia pada mode akun privat."},409);
export async function GET(){
  if(isDemoOnly())return demoResponse(demoWalletPayload());
  const backend=await resolveFinancialBackend();if(backend.kind==="unavailable")return backend.response;if(backend.kind!=="supabase")return unsupported();
  const {client,userId}=backend.session;
  try{
    const [summary,cats,tx]=await Promise.all([client.rpc("pundira_wallet_summary"),rows(client,userId,"user_categories"),rows(client,userId,"wallet_transfers")]);
    if(summary.error)throwQueryError(summary.error,"Saldo belum dapat dimuat.");
    const s=summary.data as Pick<WalletPayload,"wallets"|"unallocated"|"total">|null;
    if(!s||!Array.isArray(s.wallets)||!exactInteger(s.total)||!exactInteger(s.unallocated)||s.wallets.some(w=>!validId(w.id)||!validLabel(w.name,60)||!walletKinds.includes(w.kind)||!exactInteger(w.openingBalance)||!exactInteger(w.balance)))throw new FinancialDataApiError("Saldo belum dapat diverifikasi.",502);
    const categories:CustomCategory[]=cats.map(c=>({id:safeInteger(c.id,"ID kategori"),name:String(c.name),type:c.type as CustomCategory["type"],color:c.color as CustomCategory["color"],archived:c.archived===true}));
    const transfers:Transfer[]=tx.map(t=>({id:safeInteger(t.id,"ID transfer"),fromWalletId:safeInteger(t.from_wallet_id,"Dompet asal"),toWalletId:safeInteger(t.to_wallet_id,"Dompet tujuan"),amount:safeInteger(t.amount,"Nominal transfer"),date:String(t.date),note:String(t.note)})).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
    return privateJson({...s,categories,transfers});
  }catch(e){return financialErrorResponse(e,"Dompet belum dapat dimuat.");}
}
export async function POST(request:Request){
  if(isDemoOnly())return demoWriteBlocked();
  const backend=await resolveFinancialBackend();if(backend.kind==="unavailable")return backend.response;if(backend.kind!=="supabase")return unsupported();
  const b=await jsonBody(request);if(!b)return privateJson({error:"Data tidak valid."},400);
  const {client}=backend.session;
  try{
    let result;
    if(b.action==="wallet"&&validLabel(b.name,60)&&walletKinds.includes(b.kind as never)&&validOpening(b.openingBalance)){
      result=await client.from("wallets").insert({name:b.name,kind:b.kind,opening_balance:b.openingBalance}).select("id").single();
    }else if(b.action==="category"&&validLabel(b.name)&&!reservedCategory(b.name)&&(b.type==="income"||b.type==="expense")&&categoryColors.includes(b.color as never)){
      result=await client.from("user_categories").insert({name:b.name,type:b.type,color:b.color}).select("id").single();
    }else if(b.action==="transfer"&&validId(b.fromWalletId)&&validId(b.toWalletId)&&b.fromWalletId!==b.toWalletId&&validAmount(b.amount)&&validTransactionDate(b.date)&&typeof b.note==="string"&&b.note.trim().length<=120&&(b.requestId===undefined||(typeof b.requestId==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.requestId)))){
      const payload={from_wallet_id:b.fromWalletId,to_wallet_id:b.toWalletId,amount:b.amount,date:b.date,note:b.note.trim(),...(b.requestId?{request_id:b.requestId}:{})};
      result=await client.from("wallet_transfers").insert(payload).select("id").single();
      if(result.error?.code==="23505"&&b.requestId){
        const existing=await client.from("wallet_transfers").select("id,from_wallet_id,to_wallet_id,amount,date,note").eq("user_id",backend.session.userId).eq("request_id",b.requestId).maybeSingle();
        const t=existing.data;
        if(!existing.error&&t&&Number(t.from_wallet_id)===b.fromWalletId&&Number(t.to_wallet_id)===b.toWalletId&&Number(t.amount)===b.amount&&t.date===b.date&&t.note===b.note.trim())return privateJson({id:safeInteger(t.id,"Transfer")});
        return privateJson({error:"Permintaan transfer sudah digunakan."},409);
      }
    }else return privateJson({error:"Periksa nama, kategori, dompet, nominal atau tanggal."},400);
    if(result.error)throwQueryError(result.error,"Nama sudah digunakan atau data terkait tidak tersedia.");
    return privateJson({id:safeInteger(result.data?.id,"ID data")},201);
  }catch(e){return financialErrorResponse(e,"Belum dapat menyimpan.");}
}
export async function PATCH(request:Request){
  if(isDemoOnly())return demoWriteBlocked();
  const backend=await resolveFinancialBackend();if(backend.kind==="unavailable")return backend.response;if(backend.kind!=="supabase")return unsupported();
  const b=await jsonBody(request);if(!b||!validId(b.id)||typeof b.archived!=="boolean"||(b.action!=="wallet"&&b.action!=="category"))return privateJson({error:"Data tidak valid."},400);
  try{
    const {data,error}=await backend.session.client.from(b.action==="wallet"?"wallets":"user_categories").update({archived:b.archived}).eq("id",b.id).eq("user_id",backend.session.userId).select("id");
    if(error)throwQueryError(error,"Data belum dapat diperbarui.");
    return data?.length?privateJson({ok:true}):privateJson({error:"Data tidak ditemukan."},404);
  }catch(e){return financialErrorResponse(e);}
}
export async function DELETE(request:Request){
  if(isDemoOnly())return demoWriteBlocked();
  const backend=await resolveFinancialBackend();if(backend.kind==="unavailable")return backend.response;if(backend.kind!=="supabase")return unsupported();
  const params=new URL(request.url).searchParams;const id=Number(params.get("id"));
  if(params.get("action")!=="transfer"||!validId(id))return privateJson({error:"Transfer tidak valid."},400);
  try{const {data,error}=await backend.session.client.from("wallet_transfers").delete().eq("user_id",backend.session.userId).eq("id",id).select("id");if(error)throwQueryError(error,"Transfer belum dapat dihapus.");return data?.length?privateJson({ok:true}):privateJson({error:"Transfer tidak ditemukan."},404);}catch(e){return financialErrorResponse(e);}
}
