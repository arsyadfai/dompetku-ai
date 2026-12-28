import type { FinancialReport, FinancialFinding, ReportEvidence } from "./financial-report.ts";
import { isDemoOnly } from "./deployment-mode.ts";

const scenarios = ["surplus","deficit","balanced","spending","saving","recording"] as const;
type Scenario = typeof scenarios[number];
type Tip = { title:string; explanation:string };
type Tips = Record<Scenario,Tip>;
type BudgetSummary = { month:string; count:number; over:number; highest?:{category:string;used:number;limit:number} };
type GoalSummary = { count:number; completed:number };
const money=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
const safeText=(v:unknown,max:number):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=max&&!/[\d]|\*\*|__|`|https?:\/\/|\b(?:saham|kripto|crypto|forex|pinjaman|investasi)\b/i.test(v);
const prompt="Buat pustaka saran edukasi pengelolaan uang dalam Bahasa Indonesia yang santai dan ramah untuk ENAM situasi HIPOTETIS: surplus (pemasukan melebihi pengeluaran), deficit (pengeluaran melebihi pemasukan), balanced (keduanya seimbang), spending (meninjau kategori pengeluaran), saving (membiasakan tabungan), recording (belum cukup catatan pengeluaran). Berikan satu judul pendek dan satu penjelasan praktis per situasi. Tidak mengasumsikan angka, identitas, atau transaksi siapa pun. Jangan menyarankan investasi, utang, produk, penyedia layanan, saham, atau kripto. Jangan gunakan angka, markdown, atau klaim personal. Setiap judul maksimal enam kata; setiap penjelasan maksimal tiga puluh kata. Hanya JSON sesuai skema.";
const tipSchema={type:"OBJECT",properties:{title:{type:"STRING"},explanation:{type:"STRING"}},required:["title","explanation"]};
const schema={type:"OBJECT",properties:Object.fromEntries(scenarios.map(key=>[key,tipSchema])),required:scenarios};

// Explicitly no hosted/production Gemini calls; staging uses existing key only.
// This reads configuration presence, never financial data.
export function geminiGuidanceEnabled(env:Record<string,string|undefined>=process.env){
  return env.NODE_ENV==="development"&&!isDemoOnly(env)&&env.PUNDIRA_PRIVATE_DATA_MODE==="true"&&Boolean(env.GEMINI_API_KEY?.trim());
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
        const res=await fetcher("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",{
          method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},cache:"no-store",
          redirect:"error",signal:AbortSignal.timeout(12_000),
          body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:.2,maxOutputTokens:1200,responseMimeType:"application/json",responseSchema:schema}})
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
export const getGuidance=createGuidanceProvider();

// Locally generated insights and evidence. Numeric claims never enter the AI prompt.
export function enrichLocalReport(report:FinancialReport,count:number,goals:GoalSummary,budget?:BudgetSummary):FinancialReport{
  if(!count)return report;
  const {income,expense,balance}=report.financialOverview;
  const findings:FinancialFinding[]=[{
    title:"Kondisi arus kas",
    explanation:balance>0?"Pemasukan tercatat lebih besar daripada pengeluaran.":balance<0?"Pengeluaran tercatat lebih besar daripada pemasukan.":"Pemasukan dan pengeluaran tercatat seimbang.",
    evidence:[{label:"Pemasukan",value:money(income)},{label:"Pengeluaran",value:money(expense)},{label:"Arus kas bersih",value:money(balance)}]
  },...report.findings.slice(0,1)];
  if(!report.findings.length)findings.push({title:"Catatan pengeluaran",explanation:"Belum ada pengeluaran tercatat pada periode ini.",evidence:[{label:"Pengeluaran",value:money(expense)}]});
  if(budget&&budget.count>0){
    const evidence:ReportEvidence[]=[{label:"Anggaran bulan "+budget.month,value:String(budget.count)},{label:"Melebihi batas",value:String(budget.over)}];
    if(budget.highest)evidence.push({label:"Pemakaian "+budget.highest.category,value:money(budget.highest.used)+" / "+money(budget.highest.limit)});
    findings.push({title:"Pemakaian anggaran",explanation:budget.over>0?"Ada kategori yang melewati batas anggaran. Tinjau transaksi pada kategori terkait.":"Tidak ada kategori dengan pemakaian tercatat di atas batas anggaran bulan tersebut.",evidence});
  }else if(goals.count>0){
    findings.push({title:"Perjalanan target tabungan",explanation:goals.completed===goals.count?"Seluruh target tabungan tercatat sudah tercapai.":"Masih ada target tabungan yang belum tercapai. Kontribusi tidak dihitung sebagai pengeluaran transaksi.",evidence:[{label:"Target tercapai",value:goals.completed+" / "+goals.count}]});
  }else{
    const ratio=income>0?new Intl.NumberFormat("id-ID",{maximumFractionDigits:1}).format(expense/income*100)+"%":"Tidak tersedia";
    findings.push({title:"Rasio penggunaan pemasukan",explanation:income>0?"Bandingkan pengeluaran tercatat dengan pemasukan periode ini.":"Belum ada pemasukan tercatat untuk menghitung rasio.",evidence:[{label:"Pengeluaran terhadap pemasukan",value:ratio}]});
  }
  return {...report,findings,limitations:[...report.limitations,"Ini bukan nasihat keuangan resmi."]};
}

export function applyGuidance(report:FinancialReport,tips:Tips,goals:GoalSummary):FinancialReport{
  const {expense,balance}=report.financialOverview;
  const primary:Scenario=balance>0?"surplus":balance<0?"deficit":"balanced";
  const secondary:Scenario=expense>0?"spending":goals.count>0?"saving":"recording";
  const evidence1=[{label:"Arus kas bersih",value:money(balance)}];
  const evidence2=secondary==="spending"?[{label:"Pengeluaran tercatat",value:money(expense)}]:secondary==="saving"?[{label:"Jumlah target",value:String(goals.count)}]:[{label:"Pengeluaran tercatat",value:money(expense)}];
  return {...report,recommendations:[
    {...tips[primary],reason:"Pundira memilih saran umum berdasarkan kondisi arus kas yang dihitung secara lokal.",evidence:evidence1},
    {...tips[secondary],reason:"Pundira memilih saran umum berdasarkan catatan dan target yang tersedia.",evidence:evidence2}
  ],limitations:["Temuan dan angka berasal dari data lokal. Gemini hanya membuat saran umum tanpa menerima informasi akun atau transaksi.","Ini bukan nasihat keuangan resmi."]};
}
