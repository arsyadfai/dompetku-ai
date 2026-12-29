import assert from "node:assert/strict";
import test from "node:test";
import { categoryNames, reservedCategory, validId, validLabel, validOpening, computeWalletBalances } from "./wallet-model.ts";
import { demoWalletPayload, demoTransactionPayload } from "./demo-data.ts";
import { validTransaction } from "./validation.ts";
const base=[{id:1,name:"Bank",kind:"bank",openingBalance:"2000000",archived:false},{id:2,name:"Tunai",kind:"cash",openingBalance:"250000",archived:false}];
test("transfer changes balances without changing total, opening balances stay outside cash flow",()=>{
 const tx=[{wallet_id:1,type:"income",amount:500000},{wallet_id:2,type:"expense",amount:50000},{wallet_id:null,type:"expense",amount:10000}];
 const moved=[{id:1,fromWalletId:1,toWalletId:2,amount:100000,date:"2026-12-28",note:"Tarik tunai"}];
 const before=computeWalletBalances(base,tx,[]),after=computeWalletBalances(base,tx,moved);
 assert.equal(before.total,after.total);assert.equal(after.wallets[0].balance,"2400000");assert.equal(after.wallets[1].balance,"300000");assert.equal(after.unallocated,"-10000");
});
test("transfers only between separate existing wallets",()=>{assert.throws(()=>computeWalletBalances(base,[],[{fromWalletId:1,toWalletId:1,amount:1}]));assert.throws(()=>computeWalletBalances(base,[],[{fromWalletId:1,toWalletId:3,amount:1}]));});
test("wallet totals remain exact beyond JavaScript safe integer",()=>{
 const huge=[{...base[0],openingBalance:"9007199254740991"},{...base[1],openingBalance:"9007199254740991"}];assert.equal(computeWalletBalances(huge,[],[]).total,"18014398509481982");
});
test("custom categories typed, archived excluded, historical label remains editable",()=>{
 const custom=[{id:1,type:"expense",name:"Kucing",color:"green",archived:false},{id:2,type:"income",name:"Komisi",color:"blue",archived:false},{id:3,type:"expense",name:"Lama",color:"orange",archived:true}];
 assert.ok(categoryNames("expense",custom).includes("Kucing"));assert.ok(!categoryNames("income",custom).includes("Kucing"));assert.ok(!categoryNames("expense",custom).includes("Lama"));assert.ok(categoryNames("expense",custom,"Lama").includes("Lama"));
 assert.ok(reservedCategory("gAjI"));assert.ok(!reservedCategory("Kucing"));
});
test("wallet and label input guards reject malformed values",()=>{assert.equal(validId(0),false);assert.equal(validId(Number.MAX_SAFE_INTEGER+1),false);assert.equal(validOpening(0),true);assert.equal(validOpening(-1),false);assert.equal(validLabel("  salah"),false);assert.equal(validLabel("a\nb"),false);assert.equal(validLabel("Kopi & makan"),true);});
test("legacy category validation stays closed, private labels validated at database",()=>{
 const t={type:"expense",amount:5000,category:"Kucing",description:"Makan kucing",date:"2026-12-28"};assert.equal(validTransaction(t,"2026-12-28"),false);assert.equal(validTransaction(t,"2026-12-28",true),true);
});
test("demo wallet payload and fictional transactions reconcile",()=>{
 const date="2026-12-28",p=demoWalletPayload(date),t=demoTransactionPayload(date);assert.equal(p.demoOnly,true);assert.equal(p.wallets.length,3);assert.equal(p.unallocated,"0");assert.ok(t.transactions.every(x=>p.wallets.some(w=>w.id===x.wallet_id)));assert.equal(BigInt(p.total),p.wallets.reduce((a,w)=>a+BigInt(w.openingBalance),0n)+BigInt(t.totals.income.value)-BigInt(t.totals.expense.value));
});
