import {test} from "node:test";
import assert from "node:assert/strict";
import {paginate,ledgerRows} from "./list-pagination.ts";
test("10 rows at a time, last page and empty result",()=>{
 const rows=Array.from({length:54},(_,i)=>i+1);
 assert.deepEqual(paginate(rows,1).rows,[1,2,3,4,5,6,7,8,9,10]);
 assert.deepEqual(paginate(rows,6).rows,[51,52,53,54]);
 assert.equal(paginate(rows,7).page,6);
 assert.deepEqual(paginate([],6),{page:1,pageCount:1,total:0,first:0,last:0,rows:[]});
});
test("pagination clamps after filtered items or deletion",()=>{
 assert.equal(paginate([1,2],5).page,1);
 assert.equal(paginate([1,2],0).first,1);
});
test("ledger month filters preserve opening balance and chronological order",()=>{
 const rows=[{id:4,date:"2026-12-02",type:"expense",amount:100},{id:3,date:"2026-12-01",type:"income",amount:200},{id:1,date:"2026-11-01",type:"income",amount:1000},{id:2,date:"2026-12-01",type:"expense",amount:300}];
 assert.deepEqual(ledgerRows(rows,"2026-12").map(r=>[r.transaction.id,r.running]),[[2,700],[3,900],[4,800]]);
 assert.deepEqual(ledgerRows(rows,"2026-10"),[]);
 assert.equal(ledgerRows(rows).at(-1).running,800);
});
test("second ledger page retains prior running balances",()=>{
 const rows=Array.from({length:24},(_,i)=>({id:i+1,date:"2026-12-01",type:"income",amount:100}));
 const second=paginate(ledgerRows(rows),2);
 assert.equal(second.rows[0].running,1100);
 assert.equal(second.rows.at(-1).running,2000);
});
