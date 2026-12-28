"use client";
import { useState } from "react";
import { buildExpenseDonut, type ExpenseCategory } from "@/lib/expense-donut";
const colors=["#b94b29","#387c64","#c28d39","#104f3f","#a57891","#8d9667"];
const currency=(value:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);
const compactCurrency=(value:number)=>"Rp "+new Intl.NumberFormat("id-ID",{notation:"compact",maximumFractionDigits:1}).format(value);
const percent=(value:number)=>value>0&&value<.1?"<0,1%":new Intl.NumberFormat("id-ID",{maximumFractionDigits:1}).format(value)+"%";
export function ExpenseDonut({entries,compact=false}:{entries:readonly ExpenseCategory[];compact?:boolean}){
 const data=buildExpenseDonut(entries);
 const [selected,setSelected]=useState<string|null>(null);
 const active=data.slices.find(slice=>slice.key===selected);
 if(data.total===null)return <p className="form-error" role="status">Total kategori tidak dapat dihitung dengan aman.</p>;
 if(data.total===0||data.slices.length===0)return <div className="expense-donut-empty"><div className="expense-empty-ring" aria-hidden="true"/><div><b>Belum ada pengeluaran.</b><p>Catat pengeluaran untuk melihat distribusinya.</p></div></div>;
 const centerValue=active?percent(active.share):compactCurrency(data.total);
 const centerFont=Math.min(9.5,52/(centerValue.length*.65));
 return <div className={"expense-donut"+(compact?" expense-donut-compact":"")}>
  <div className="expense-donut-layout">
   <figure className="expense-donut-figure">
   <div className="expense-donut-graphic" role="img" aria-label={active?active.name+", "+currency(active.amount)+", "+percent(active.share):"Distribusi pengeluaran, total "+currency(data.total)}>
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="43" fill="none" stroke="var(--rule)" strokeWidth="19"/>{data.slices.map((slice,i)=><circle key={slice.key} cx="60" cy="60" r="43" fill="none" stroke={colors[i]} strokeWidth={active?.key===slice.key?22:19} strokeDasharray={slice.length+" "+(100-slice.length)} strokeDashoffset={-slice.start} pathLength="100" transform="rotate(-90 60 60)" className={active&&active.key!==slice.key?"donut-slice dimmed":"donut-slice"}/>)}<g className="expense-donut-center" textAnchor="middle"><text x="60" y="55" fontSize="6.3" className="expense-donut-center-label">{active?"PORSI":"TOTAL"}</text><text x="60" y="66" fontSize={centerFont} className="expense-donut-center-value">{centerValue}</text></g></svg>
   </div>
   {!compact&&<figcaption className="expense-donut-caption" aria-live="polite"><span>{active?active.name:"Total pengeluaran"}</span><strong>{currency(active?.amount??data.total)}</strong></figcaption>}
   </figure>
   <ul className="expense-donut-legend" aria-label="Kategori pengeluaran">{data.slices.map((slice,i)=><li key={slice.key}><button type="button" className={active?.key===slice.key?"selected":""} aria-pressed={active?.key===slice.key} onClick={()=>setSelected(active?.key===slice.key?null:slice.key)}><span className="expense-legend-label"><i style={{background:colors[i]}} aria-hidden="true"/><span>{slice.name}</span></span><span className="expense-legend-value"><b>{currency(slice.amount)}</b><small>{percent(slice.share)}</small></span></button></li>)}</ul>
  </div>
  {data.others.length>0&&<details className="expense-donut-details"><summary>Rincian kategori lain</summary>{data.others.map(([name,amount])=><div key={name}><span>{name}</span><b>{currency(amount)}</b></div>)}</details>}
 </div>
}
