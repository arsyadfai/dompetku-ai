import { sumRupiahSafely } from "./financial-precision.ts";
export type ExpenseCategory = readonly [string, number];
export type ExpenseSlice = {key:string;name:string;amount:number;share:number;start:number;length:number};
export function buildExpenseDonut(entries: readonly ExpenseCategory[]) {
  if (entries.some(([,amount])=>!Number.isSafeInteger(amount)||amount<0)) return {total:null,slices:[] as ExpenseSlice[],others:[] as ExpenseCategory[]};
  const sorted = entries.filter(([,amount])=>amount>0).slice().sort((a,b)=>b[1]-a[1]);
  const total = sumRupiahSafely(sorted.map(([,amount])=>amount)).value;
  if (total===null||total===0) return {total,slices:[] as ExpenseSlice[],others:[] as ExpenseCategory[]};
  const others=sorted.length>6?sorted.slice(5):[];
  const visible=sorted.length>6?sorted.slice(0,5):sorted;
  const data=visible.map(([name,amount],i)=>({key:"category:"+i,name,amount}));
  if (others.length) {
    const amount=sumRupiahSafely(others.map(([,v])=>v)).value;
    if(amount===null)return {total:null,slices:[] as ExpenseSlice[],others:[] as ExpenseCategory[]};
    data.push({key:"others",name:"Kategori lain ("+others.length+")",amount});
  }
  let start=0;
  const slices=data.map((item,i)=>{
    const share=item.amount/total*100;
    const length=Math.max(0,i===data.length-1?100-start:Math.min(share,100-start));
    const slice={...item,share,start,length};
    start+=length;
    return slice;
  });
  return {total,slices,others};
}
