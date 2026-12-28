import test from "node:test";
import assert from "node:assert/strict";
import { buildExpenseDonut } from "./expense-donut.ts";
test("empty and single category",()=>{assert.equal(buildExpenseDonut([]).total,0);const r=buildExpenseDonut([["Food",2500]]);assert.equal(r.total,2500);assert.equal(r.slices[0].length,100);});
test("category sizes add to total and full circle",()=>{const r=buildExpenseDonut([["Makanan",1200000],["Transportasi",450000],["Tagihan",1500000]]);assert.equal(r.total,3150000);assert.equal(r.slices.reduce((s,x)=>s+x.amount,0),3150000);assert.ok(Math.abs(r.slices.reduce((s,x)=>s+x.length,0)-100)<1e-8);});
test("many categories are grouped without losing amount",()=>{const r=buildExpenseDonut(Array.from({length:9},(_,i)=>["Cat "+i,i+1]));assert.equal(r.total,45);assert.equal(r.slices.length,6);assert.equal(r.others.length,4);assert.equal(r.slices.at(-1).amount,10);});
test("unsafe amounts do not produce a misleading ring",()=>{assert.equal(buildExpenseDonut([["A",Number.MAX_SAFE_INTEGER],["B",1]]).total,null);assert.equal(buildExpenseDonut([["A",-1]]).total,null);});
