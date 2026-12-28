import type {FinancialReport, FinancialFinding, FinancialRecommendation, ReportEvidence} from "./financial-report.ts";

export type GoalSummary={count:number;completed:number;priority?:{name:string;targetAmount:number;saved:number;status:"running"|"late"|"achieved"}};
export type BudgetSummary={month:string;count:number;over:number;highest?:{category:string;used:number;limit:number}};
export type CategorySummary={category:string;amount:number};
export const money=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
const ratio=(n:number,d:number)=>d>0?new Intl.NumberFormat("id-ID",{maximumFractionDigits:1}).format(n/d*100)+"%":"Tidak tersedia";
const remaining=(goal:NonNullable<GoalSummary["priority"]>)=>Math.max(0,goal.targetAmount-goal.saved);
export function largestExpenseCategory(rows:readonly {type:"income"|"expense";category:string;amount:number}[]):CategorySummary|undefined {
 const totals=new Map<string,number>();
 for(const row of rows)if(row.type==="expense")totals.set(row.category,(totals.get(row.category)??0)+row.amount);
 const top=[...totals].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];
 return top?{category:top[0],amount:top[1]}:undefined;
}

export function localRecommendations(report:FinancialReport,goals:GoalSummary,budget?:BudgetSummary,top?:CategorySummary):FinancialRecommendation[]{
 const {income,expense,balance}=report.financialOverview;
 const goal=goals.priority&&remaining(goals.priority)>0?goals.priority:undefined;
 const flow:FinancialRecommendation=balance>0?{
   title:goal?"Sisihkan uang untuk targetmu":"Sisihkan sisa pemasukan",
   explanation:goal?`Jika selisih ${money(balance)} masih tersedia setelah semua kebutuhan wajib, pertimbangkan kontribusi untuk target ${goal.name}. Target itu masih membutuhkan ${money(remaining(goal))}.`:`Dari selisih ${money(balance)}, periksa dulu tagihan yang belum tercatat. Jika masih tersedia, pisahkan sebagian ke tabungan atau dana darurat.`,
   reason:"Pemasukan tercatat lebih besar daripada pengeluaran; selisih ini bukan saldo rekening.",
   evidence:[{label:"Selisih transaksi",value:money(balance)},...(goal?[{label:"Sisa target",value:money(remaining(goal))}]:[])]
 }:balance<0?{
   title:"Kurangi selisih pengeluaran",
   explanation:`Pengeluaran melebihi pemasukan ${money(-balance)}. Tinjau belanja yang bisa ditunda atau dikurangi sebesar selisih itu, tanpa mengorbankan kebutuhan pokok. Jika belum memungkinkan, buat rencana bertahap.`,
   reason:"Uang keluar lebih banyak daripada uang masuk.",evidence:[{label:"Kekurangan arus kas",value:money(-balance)}]
 }:{
   title:"Jaga keseimbangan uang",
   explanation:"Belum ada selisih positif dari transaksi pada periode ini. Periksa kebutuhan yang akan datang sebelum menambah pengeluaran atau kontribusi tabungan.",
   reason:"Uang masuk dan keluar sama banyak.",evidence:[{label:"Pemasukan",value:money(income)},{label:"Pengeluaran",value:money(expense)}]
 };
 const b=budget?.highest;
 let spending:FinancialRecommendation;
 if(b&&b.used>b.limit){
   spending={title:"Tinjau anggaran yang terlampaui",explanation:`Anggaran ${b.category} terlewati ${money(b.used-b.limit)}. Cek transaksi di kategori tersebut; tunda yang tidak wajib sampai periode berikutnya dan sesuaikan anggaran jika kebutuhan wajib berubah.`,reason:`Pemakaian ${ratio(b.used,b.limit)} dari batas ${money(b.limit)}.`,evidence:[{label:"Pengeluaran kategori",value:money(b.used)},{label:"Batas anggaran",value:money(b.limit)},{label:"Kelebihan",value:money(b.used-b.limit)}]};
 }else if(b&&b.used>0&&b.used/b.limit>=.8){
   spending={title:"Jaga sisa anggaran",explanation:`Anggaran ${b.category} tinggal ${money(b.limit-b.used)}. Cek pengeluaran yang masih direncanakan dan utamakan kebutuhan wajib agar tidak melewati batas.`,reason:`${ratio(b.used,b.limit)} anggaran sudah digunakan.`,evidence:[{label:"Pemakaian",value:money(b.used)},{label:"Sisa anggaran",value:money(b.limit-b.used)}]};
 }else if(top&&expense>0){
   const example=Math.floor(top.amount/10);
   spending={title:`Cek pengeluaran ${top.category}`,explanation:`Kategori ${top.category} menghabiskan ${money(top.amount)}. Periksa transaksi berulang dan yang tidak wajib.${example>0?` Jika sebagian bisa dihemat, simulasi pengurangan sepuluh persen setara ${money(example)} pada periode serupa.`:""}`,reason:`Kategori ini menyumbang ${ratio(top.amount,expense)} dari total pengeluaran. Simulasi bukan target wajib.`,evidence:[{label:"Pengeluaran kategori",value:money(top.amount)},{label:"Total pengeluaran",value:money(expense)}]};
 }else if(goal){
   spending={title:"Pantau target tabungan",explanation:`Target ${goal.name} masih membutuhkan ${money(remaining(goal))}. Cek progres dan rencanakan kontribusi yang sesuai dengan dana yang benar-benar tersedia.`,reason:"Target belum tercapai; tabungan tidak dihitung sebagai pengeluaran transaksi.",evidence:[{label:"Terkumpul",value:money(goal.saved)},{label:"Sisa target",value:money(remaining(goal))}]};
 }else{
   spending={title:"Lengkapi catatan transaksi",explanation:"Catat semua belanja dan pemasukan agar Pundi bisa melihat pola yang lebih akurat di periode berikutnya.",reason:"Belum ada kategori pengeluaran yang dapat dianalisis.",evidence:[{label:"Pengeluaran",value:money(expense)}]};
 }
 return [flow,spending];
}

export function enrichLocalReport(report:FinancialReport,count:number,goals:GoalSummary,budget?:BudgetSummary,top?:CategorySummary):FinancialReport{
 if(!count)return {...report,limitations:[...report.limitations,"Ini bukan nasihat keuangan resmi."]};
 const {income,expense,balance}=report.financialOverview;
 const goal=goals.priority&&remaining(goals.priority)>0?goals.priority:undefined;
 const b=budget?.highest;
 const summary=balance>0?`Uang masuk lebih banyak daripada uang keluar sebesar ${money(balance)}.`:balance<0?`Uang keluar lebih banyak daripada uang masuk sebesar ${money(-balance)}.`:"Uang masuk dan keluar seimbang.";
 const summaryCategory=top?` Pengeluaran terbesar adalah ${top.category}, sebesar ${money(top.amount)} (${ratio(top.amount,expense)} dari pengeluaran).` :expense>0?" "+(report.findings[0]?.explanation??"Pengeluaran tercatat pada periode ini."):" Belum ada pengeluaran yang tercatat.";
 const summaryNext=b&&b.used>b.limit?` Prioritaskan anggaran ${b.category} yang melewati batas sebesar ${money(b.used-b.limit)}.`:goal?` Target ${goal.name} masih membutuhkan ${money(remaining(goal))}. Setelah kebutuhan wajib terpenuhi, tinjau apakah ada dana yang bisa dialokasikan.`:" Periksa kebutuhan rutin dan anggaran sebelum membuat keputusan belanja berikutnya.";
 const findings:FinancialFinding[]=[{
  title:"Kondisi uang masuk dan keluar",
  explanation:income>0?`Dari ${money(income)} uang masuk, ${money(expense)} sudah keluar (${ratio(expense,income)} dari pemasukan). ${balance>=0?`Selisihnya ${money(balance)}.`:`Pengeluaran melebihi pemasukan ${money(-balance)}.`}`:expense>0?`Ada pengeluaran ${money(expense)}, tetapi belum ada pemasukan tercatat pada periode ini. Periksa apakah pencatatan pemasukan sudah lengkap.`:"Belum ada pemasukan atau pengeluaran yang tercatat.",
  evidence:[{label:"Pemasukan",value:money(income)},{label:"Pengeluaran",value:money(expense)},{label:"Selisih transaksi",value:money(balance)}]
 }];
 if(top&&expense>0)findings.push({title:"Kategori pengeluaran terbesar",explanation:`${top.category} menyumbang ${ratio(top.amount,expense)} dari seluruh pengeluaran. Jumlahnya ${money(top.amount)}; kategori ini layak ditinjau lebih dulu.`,evidence:[{label:"Pengeluaran "+top.category,value:money(top.amount)},{label:"Bagian dari pengeluaran",value:ratio(top.amount,expense)}]});
 else if(report.findings.length)findings.push(report.findings[0]);
 else findings.push({title:"Catatan pengeluaran",explanation:"Belum ada pengeluaran yang tercatat.",evidence:[{label:"Pengeluaran",value:money(expense)}]});
 if(budget&&budget.count>0){
   const ev:ReportEvidence[]=[{label:"Anggaran bulan "+budget.month,value:String(budget.count)},{label:"Melebihi batas",value:String(budget.over)}];
   if(b)ev.push({label:"Pemakaian "+b.category,value:money(b.used)+" / "+money(b.limit)});
   const budgetText=b?b.used>b.limit?`${b.category} memakai ${ratio(b.used,b.limit)} anggaran, melebihi batas ${money(b.used-b.limit)}.`:`${b.category} memakai ${ratio(b.used,b.limit)} anggaran; tersisa ${money(b.limit-b.used)}.`:`${budget.count} anggaran aktif pada bulan ini.`;
   findings.push({title:"Anggaran dan target",explanation:budgetText+(goal?` Target ${goal.name} masih membutuhkan ${money(remaining(goal))}.`:""),evidence:ev});
 }else if(goal){
   findings.push({title:"Progres target tabungan",explanation:`Target ${goal.name} sudah terkumpul ${money(goal.saved)} dari ${money(goal.targetAmount)}. Masih perlu ${money(remaining(goal))} untuk tercapai.`,evidence:[{label:"Terkumpul",value:money(goal.saved)},{label:"Sisa target",value:money(remaining(goal))}]});
 }else if(goals.count>0){
   findings.push({title:"Progres target tabungan",explanation:`${goals.completed} dari ${goals.count} target sudah tercapai. Kontribusi tabungan tidak dihitung sebagai pengeluaran transaksi.`,evidence:[{label:"Target tercapai",value:goals.completed+" / "+goals.count}]});
 }else{
   findings.push({title:"Rasio penggunaan pemasukan",explanation:income>0?`${ratio(expense,income)} dari pemasukan digunakan untuk pengeluaran. Atur anggaran per kategori agar lebih mudah menentukan batas belanja berikutnya.`:"Belum ada pemasukan yang tercatat untuk menghitung rasio.",evidence:[{label:"Pengeluaran terhadap pemasukan",value:ratio(expense,income)}]});
 }
 const result={...report,summary:summary+summaryCategory+"\n\n"+summaryNext.trim()+(count<5?" Catatan yang tersedia masih terbatas ("+count+" transaksi), jadi hasil ini menggambarkan catatan tersebut, bukan seluruh kondisi keuanganmu.":" Hasil ini hanya merangkum transaksi yang sudah kamu catat."),findings,limitations:[...report.limitations,"Ini bukan nasihat keuangan resmi."]};
 return {...result,recommendations:localRecommendations(result,goals,budget,top)};
}
