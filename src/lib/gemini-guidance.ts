import {mkdir,open} from "node:fs/promises";
import {join} from "node:path";
import type { FinancialReport } from "./financial-report.ts";
import { type GoalSummary } from "./financial-insights.ts";
export { enrichLocalReport } from "./financial-insights.ts";
import { isDemoOnly, isHostedPrivateEnabled } from "./deployment-mode.ts";
import seed from "./gemini-guidance-seed.json" with {type:"json"};

const scenarios = ["surplus","deficit","balanced","spending","saving","recording"] as const;
type Scenario = typeof scenarios[number];
type Tip = { title:string; explanation:string };
type Tips = Record<Scenario,Tip>;
const safeText=(v:unknown,max:number):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=max&&!/[\d]|\*\*|__|`|https?:\/\/|\b(?:saham|kripto|crypto|forex|pinjaman|investasi)\b/i.test(v);
const prompt="Buat pustaka saran edukasi pengelolaan uang dalam Bahasa Indonesia yang santai dan ramah untuk ENAM situasi HIPOTETIS: surplus (pemasukan melebihi pengeluaran), deficit (pengeluaran melebihi pemasukan), balanced (keduanya seimbang), spending (meninjau kategori pengeluaran), saving (membiasakan tabungan), recording (belum cukup catatan pengeluaran). Berikan satu judul pendek dan satu penjelasan praktis per situasi. Tidak mengasumsikan angka, identitas, atau transaksi siapa pun. Jangan menyarankan investasi, utang, produk, penyedia layanan, saham, atau kripto. Jangan gunakan angka, markdown, atau klaim personal. Setiap judul maksimal enam kata; setiap penjelasan maksimal tiga puluh kata. Hanya JSON sesuai skema.";
const tipSchema={type:"OBJECT",properties:{title:{type:"STRING"},explanation:{type:"STRING"}},required:["title","explanation"]};
const schema={type:"OBJECT",properties:Object.fromEntries(scenarios.map(key=>[key,tipSchema])),required:scenarios};

// Explicitly no hosted/production Gemini calls; staging uses existing key only.
// This reads configuration presence, never financial data.
export function geminiGuidanceEnabled(env:Record<string,string|undefined>=process.env){
  return env.NODE_ENV==="development"&&!isDemoOnly(env)&&env.PUNDIRA_PRIVATE_DATA_MODE==="true"&&Boolean(env.GEMINI_API_KEY?.trim());
}

// Hosted accounts may use the verified, pre-generated generic advice only. No external call or API key.
export function geminiTipsAvailable(env:Record<string,string|undefined>=process.env){
  return geminiGuidanceEnabled(env)||isHostedPrivateEnabled(env);
}

export function parseGuidance(payload:unknown):Tips|null{
  if(!payload||typeof payload!=="object")return null;
  const obj=payload as Record<string,unknown>;
  if(Object.keys(obj).length!==scenarios.length)return null;
  const tips={} as Tips;
  for(const key of scenarios){
    const value=obj[key];
    if(!value||typeof value!=="object"||Array.isArray(value))return null;
    const item=value as Record<string,unknown>;
    if(Object.keys(item).length!==2||!safeText(item.title,90)||!safeText(item.explanation,320))return null;
    tips[key]={title:item.title.trim(),explanation:item.explanation.trim()};
  }
  return tips;
}

// Only the constant prompt and schema leave Pundira. All scenarios are generated together,
// independently of account, transactions, selected period, amounts, or user activity.
export function createGuidanceProvider(fetcher:typeof fetch=fetch,now=Date.now){
  let cached:Tips|null=null, expires=0, retryAt=0;
  let pending:Promise<Tips|null>|null=null;
  return async function getGuidance(key:string):Promise<Tips|null>{
    if(cached&&now()<expires)return cached;
    if(pending)return pending;
    if(now()<retryAt)return null;
    retryAt=now()+5*60_000;
    pending=(async()=>{
      try{
        const res=await fetcher("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",{
          method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},cache:"no-store",
          redirect:"error",signal:AbortSignal.timeout(18_000),
          body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:.2,maxOutputTokens:1500,responseMimeType:"application/json",responseSchema:schema}})
        });
        if(!res.ok)return null;
        const payload=await res.json();
        const candidate=payload?.candidates?.[0];
        if(candidate?.finishReason!=="STOP"||!Array.isArray(candidate?.content?.parts))return null;
        const text=candidate.content.parts.map((part:{text?:unknown})=>typeof part.text==="string"?part.text:"").join("");
        if(!text||text.length>10_000)return null;
        const result=parseGuidance(JSON.parse(text));
        if(result){cached=result;expires=now()+24*60*60_000;}
        return result;
      }catch{return null;}finally{pending=null;}
    })();
    return pending;
  };
}
export async function claimDailyGuidanceSlot(directory:string,now=Date.now()):Promise<boolean>{
  const date=new Date(now).toLocaleDateString("sv-SE",{timeZone:"Asia/Jakarta"});
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
  try{
    await mkdir(directory,{recursive:true});
    // Cross-process atomic reservation; errors fail closed instead of spending quota.
    const slot=await open(join(directory,date+".lock"),"wx");
    await slot.close();
    return true;
  }catch{return false;}
}

export const getGuidance=createGuidanceProvider(async (url,init)=>{
  const directory=join(process.cwd(),".pundira-ai-cache");
  if(!await claimDailyGuidanceSlot(directory))return new Response(null,{status:429});
  return fetch(url,init);
});
export function getSavedGuidance(){
  const tips=parseGuidance(seed.tips);
  return tips?{tips,fresh:Date.now()-Date.parse(seed.generatedAt)<24*60*60_000}:null;
}

export function applyGuidance(report:FinancialReport,tips:Tips,goals:GoalSummary):FinancialReport{
  const {expense,balance}=report.financialOverview;
  const primary:Scenario=balance>0?"surplus":balance<0?"deficit":"balanced";
  const secondary:Scenario=expense>0?"spending":goals.count>0?"saving":"recording";
  const local=report.recommendations;
  if(local.length!==2)return report;
  return {...report,recommendations:[
    {...local[0],guidance:tips[primary].explanation},
    {...local[1],guidance:tips[secondary].explanation}
  ],limitations:["Temuan, nominal, dan alasan saran dihitung secara lokal. Gemini hanya menyusun saran umum; tidak menerima data keuangan atau akun.","Ini bukan nasihat keuangan resmi."]};
}