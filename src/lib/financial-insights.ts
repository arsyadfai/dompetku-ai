import type {FinancialReport, FinancialFinding, FinancialRecommendation, ReportEvidence} from "./financial-report.ts";

export type GoalSummary={count:number;completed:number};
type BudgetSummary={month:string;count:number;over:number;highest?:{category:string;used:number;limit:number}};
export const money=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
const ratio=(n:number,d:number)=>d>0?new Intl.NumberFormat("id-ID",{maximumFractionDigits:1}).format(n/d*100)+"%":"Tidak tersedia";

export function localRecommendations(report:FinancialReport,goals:GoalSummary):FinancialRecommendation[]{
 const {income,expense,balance}=report.financialOverview;
 const flow=balance>0?{title:"Sisihkan sisa pemasukan",explanation:"Setelah kebutuhan utama terpenuhi, pisahkan sebagian sisa pemasukan sesuai kemampuanmu.",reason:"Catatan pada periode ini menunjukkan arus kas bersih positif."}:balance<0?{title:"Tinjau pengeluaran yang bisa ditunda",explanation:"Utamakan kebutuhan pokok dan periksa belanja yang bisa dikurangi atau dijadwalkan ulang.",reason:"Pengeluaran tercatat lebih besar daripada pemasukan."}:{title:"Jaga keseimbangan arus kas",explanation:"Periksa kembali kebutuhan rutin sebelum menambah pengeluaran.",reason:"Pemasukan dan pengeluaran tercatat berada pada nilai yang sama."};
 const top=report.findings.find(f=>f.title==="Kategori pengeluaran terbesar");
 const spending=expense>0?{title:"Periksa kategori pengeluaran terbesar",explanation:"Tinjau transaksi pada kategori dengan pemakaian tertinggi dan pilih penghematan yang realistis.",reason:"Kategori ini paling banyak menggunakan dana pengeluaran.",evidence:top?.evidence??[{label:"Pengeluaran tercatat",value:money(expense)}]}:goals.count>0?{title:"Tentukan kontribusi tabungan",explanation:"Pilih kontribusi yang sesuai dengan kebutuhan dan dana yang benar-benar tersedia.",reason:"Ada target tabungan yang tercatat.",evidence:[{label:"Jumlah target",value:String(goals.count)}]}:{title:"Lengkapi catatan transaksi",explanation:"Catat pemasukan dan pengeluaran rutin agar laporan semakin mencerminkan kondisi sebenarnya.",reason:"Belum ada pengeluaran yang tercatat pada periode ini.",evidence:[{label:"Pengeluaran",value:money(expense)}]};
 return [{...flow,evidence:[{label:"Pemasukan",value:money(income)},{label:"Pengeluaran",value:money(expense)},{label:"Arus kas bersih",value:money(balance)}]},spending];
}

export function enrichLocalReport(report:FinancialReport,count:number,goals:GoalSummary,budget?:BudgetSummary):FinancialReport{
 if(!count)return {...report,limitations:[...report.limitations,"Ini bukan nasihat keuangan resmi."]};
 const {income,expense,balance}=report.financialOverview;
 const top=report.findings[0];
 const summary=income===0&&expense===0?"Pada periode ini belum ada nominal pemasukan atau pengeluaran yang tercatat.":`Pada periode ini, pemasukanmu tercatat ${money(income)} dan pengeluaran ${money(expense)}. ${balance>0?`Arus kas bersih surplus ${money(balance)}.`:balance<0?`Arus kas bersih defisit ${money(-balance)}; pengeluaran melebihi pemasukan.`:"Arus kas tercatat seimbang."}`;
 const findings:FinancialFinding[]=[{
   title:"Kondisi arus kas",
   explanation:balance>0?"Pemasukan tercatat lebih besar daripada pengeluaran.":balance<0?"Pengeluaran tercatat lebih besar daripada pemasukan.":"Pemasukan dan pengeluaran tercatat seimbang.",
   evidence:[{label:"Pemasukan",value:money(income)},{label:"Pengeluaran",value:money(expense)},{label:"Arus kas bersih",value:money(balance)}]
 },...report.findings.slice(0,1)];
 if(!top)findings.push({title:"Catatan pengeluaran",explanation:"Belum ada pengeluaran tercatat pada periode ini.",evidence:[{label:"Pengeluaran",value:money(expense)}]});
 if(budget&&budget.count>0){
   const evidence:ReportEvidence[]=[{label:"Anggaran bulan "+budget.month,value:String(budget.count)},{label:"Melebihi batas",value:String(budget.over)}];
   if(budget.highest)evidence.push({label:"Pemakaian "+budget.highest.category,value:money(budget.highest.used)+" / "+money(budget.highest.limit)});
   findings.push({title:"Pemakaian anggaran",explanation:budget.over>0?"Ada kategori yang melewati batas anggaran. Tinjau transaksi pada kategori terkait.":"Tidak ada kategori dengan pemakaian tercatat di atas batas anggaran bulan tersebut.",evidence});
 }else if(goals.count>0){
   findings.push({title:"Perjalanan target tabungan",explanation:goals.completed===goals.count?"Seluruh target tabungan tercatat sudah tercapai.":"Masih ada target tabungan yang belum tercapai. Kontribusi tidak dihitung sebagai pengeluaran transaksi.",evidence:[{label:"Target tercapai",value:goals.completed+" / "+goals.count}]});
 }else{
   findings.push({title:"Rasio penggunaan pemasukan",explanation:income>0?"Bandingkan pengeluaran tercatat dengan pemasukan periode ini.":"Belum ada pemasukan tercatat untuk menghitung rasio.",evidence:[{label:"Pengeluaran terhadap pemasukan",value:ratio(expense,income)}]});
 }
 const narrative=summary+(top?" "+top.explanation:"")+(budget?.count&&budget.over>0?" Periksa anggaran yang telah melewati batas.":"");
 const result={...report,summary:narrative,findings,limitations:[...report.limitations,"Ini bukan nasihat keuangan resmi."]};
 return {...result,recommendations:localRecommendations(result,goals)};
}
