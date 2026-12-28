import test from "node:test";
import assert from "node:assert/strict";
import {createGuidanceProvider,parseGuidance,geminiGuidanceEnabled,enrichLocalReport,applyGuidance} from "./gemini-guidance.ts";
import {createLocalFinancialReport,isFinancialReport} from "./financial-report.ts";
const keys=["surplus","deficit","balanced","spending","saving","recording"];
const valid=Object.fromEntries(keys.map(k=>[k,{title:"Tinjau catatan",explanation:"Sisihkan dana untuk kebutuhan utama."}]));
const providerPayload={candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify(valid)}]}}]};
test("guidance is only available in private development with a server key",()=>{
 const env={NODE_ENV:"development",PUNDIRA_PRIVATE_DATA_MODE:"true",GEMINI_API_KEY:"dummy"};
 assert.equal(geminiGuidanceEnabled(env),true);
 for(const override of [{VERCEL:"1"},{PUNDIRA_DEMO_ONLY:"true"},{NODE_ENV:"production"},{PUNDIRA_PRIVATE_DATA_MODE:"false"},{GEMINI_API_KEY:""}])assert.equal(geminiGuidanceEnabled({...env,...override}),false);
});
test("fixed provider prompt, header-only key, coalesced calls and daily cache",async()=>{
 let calls=0,clock=0;
 const provider=createGuidanceProvider(async(url,init)=>{calls++;assert.equal(url.includes("dummy"),false);assert.equal(init.headers["x-goog-api-key"],"dummy");const body=JSON.parse(init.body);assert.equal(body.contents.length,1);assert.equal(body.contents[0].parts[0].text.includes("HIPOTETIS"),true);assert.equal(body.contents[0].parts[0].text.includes("912345"),false);return Response.json(providerPayload);},()=>clock);
 const [a,b]=await Promise.all([provider("dummy"),provider("dummy")]);assert.deepEqual(a,valid);assert.deepEqual(b,valid);assert.equal(calls,1);
 await provider("dummy");assert.equal(calls,1);clock=24*60*60_000+1;await provider("dummy");assert.equal(calls,2);
});
test("bad output and provider failure do not break local analysis or retry in a loop",async()=>{
 assert.equal(parseGuidance({...valid,extra:valid.surplus}),null);
 assert.equal(parseGuidance({...valid,surplus:{title:"Saran",explanation:"Hemat 50 persen"}}),null);
 let calls=0; const provider=createGuidanceProvider(async()=>{calls++;return new Response("",{status:429});},()=>0);
 assert.equal(await provider("dummy"),null);assert.equal(await provider("dummy"),null);assert.equal(calls,1);
});
test("three local findings and two selected tips use only locally attached evidence",()=>{
 const raw=createLocalFinancialReport([{type:"income",amount:912345,category:"Gaji"},{type:"expense",amount:43210,category:"Privat 123"}]);
 const goals={count:1,completed:0};
 const report=enrichLocalReport(raw,2,goals,{month:"2026-12",count:1,over:0,highest:{category:"Privat 123",used:43210,limit:50000}},{category:"Privat 123",amount:43210});
 assert.equal(report.findings.length,3);assert.equal(report.recommendations.length,2);assert.match(report.summary,/uang masuk lebih banyak/i);assert.equal(isFinancialReport(report,"local"),true);
 const hybrid=applyGuidance(report,valid,goals);
 assert.equal(hybrid.recommendations.length,2);assert.equal(hybrid.recommendations[0].title,report.recommendations[0].title);assert.equal(hybrid.recommendations[0].explanation,report.recommendations[0].explanation);assert.ok(hybrid.recommendations[0].guidance);assert.deepEqual(hybrid.financialOverview,raw.financialOverview);assert.equal(isFinancialReport(hybrid,"local"),true);assert.equal(hybrid.limitations.some(t=>t.includes("bukan nasihat")),true);
});

test("actual over-budget and savings amounts drive recommendations, not Gemini generic copy",()=>{
 const rows=[{type:"income",amount:800000,category:"Gaji"},{type:"expense",amount:900000,category:"Tagihan"}];
 const goals={count:1,completed:0,priority:{name:"Dana darurat",saved:250000,targetAmount:1000000,status:"running"}};
 const raw=createLocalFinancialReport(rows);
 const report=enrichLocalReport(raw,2,goals,{month:"2026-12",count:1,over:1,highest:{category:"Tagihan",used:900000,limit:600000}},{category:"Tagihan",amount:900000});
 assert.match(report.recommendations[0].explanation,/100\.000/);
 assert.match(report.recommendations[1].explanation,/Tagihan/);
 assert.match(report.recommendations[1].explanation,/300\.000/);
 assert.match(report.findings[2].explanation,/750\.000/);
 assert.equal(isFinancialReport(report,"local"),true);
 const hybrid=applyGuidance(report,valid,goals);
 assert.equal(hybrid.recommendations[1].explanation,report.recommendations[1].explanation);
 assert.equal(isFinancialReport({...hybrid,recommendations:[{...hybrid.recommendations[0],guidance:"Beli saham 50 persen"}]},"local"),false);
 const positive=enrichLocalReport(createLocalFinancialReport([{type:"income",amount:1500000,category:"Gaji"}]),1,goals);
 assert.match(positive.recommendations[0].explanation,/Dana darurat/);
 assert.match(positive.recommendations[0].explanation,/750\.000/);
 assert.equal(isFinancialReport(positive,"local"),true);
});

test("stored guidance was generated for generic scenarios and passes strict validation",async()=>{
 const {getSavedGuidance}=await import("./gemini-guidance.ts");
 const saved=getSavedGuidance();
 assert.ok(saved);
 assert.equal(Object.keys(saved.tips).length,6);
 assert.equal(parseGuidance(saved.tips)!==null,true);
});

test("daily Gemini slot is atomic across concurrent requests and resets by Jakarta date",async()=>{
 const {claimDailyGuidanceSlot}=await import("./gemini-guidance.ts");
 const {mkdtemp,rm}=await import("node:fs/promises");
 const {tmpdir}=await import("node:os");
 const {join}=await import("node:path");
 const folder=await mkdtemp(join(tmpdir(),"pundira-guidance-qa-"));
 try{
   const day=Date.parse("2026-12-28T16:59:00Z");
   const slots=await Promise.all(Array.from({length:5},()=>claimDailyGuidanceSlot(folder,day)));
   assert.equal(slots.filter(Boolean).length,1);
   assert.equal(await claimDailyGuidanceSlot(folder,day),false);
   assert.equal(await claimDailyGuidanceSlot(folder,day+120000),true);
 }finally{await rm(folder,{recursive:true,force:true})}
});
