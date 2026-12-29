export const walletKinds = ["bank","ewallet","cash","other"] as const;
export const categoryColors = ["green","orange","blue","purple","gray"] as const;
export type WalletKind = typeof walletKinds[number];
export type CategoryColor = typeof categoryColors[number];
export type TxType = "income" | "expense";
export const incomeCategories = ["Gaji","Penjualan","Freelance","Bonus","Hadiah","Hasil investasi","Lainnya"] as const;
export const expenseCategories = ["Makanan","Transportasi","Tagihan","Belanja","Hunian","Kesehatan","Pendidikan","Hiburan","Keluarga","Donasi","Cicilan","Operasional","Pemasaran","Lainnya"] as const;
export const legacyCategories = ["Penjualan","Operasional","Gaji","Pemasaran","Transportasi","Makanan","Tagihan","Lainnya"] as const;
export type CustomCategory = { id:number; type:TxType; name:string; color:CategoryColor; archived:boolean };
export type Wallet = { id:number; name:string; kind:WalletKind; archived:boolean; openingBalance:string; balance:string };
export type Transfer = { id:number; fromWalletId:number; toWalletId:number; amount:number; date:string; note:string };
export type WalletPayload = { wallets:Wallet[]; transfers:Transfer[]; categories:CustomCategory[]; unallocated:string; total:string; demoOnly?:boolean };
export const categoryDefaults = (type:TxType) => type==="income" ? incomeCategories : expenseCategories;
export const categoryNames = (type:TxType,custom:CustomCategory[],existing?:string) => [...new Set<string>([...categoryDefaults(type),...custom.filter(c=>c.type===type&&!c.archived).map(c=>c.name),...(existing?[existing]:[])])];
export const validId=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0;
export const validLabel=(v:unknown,max=40):v is string=>typeof v==="string"&&v===v.trim()&&v.length>0&&v.length<=max&&!/[\u0000-\u001f\u007f-\u009f]/u.test(v);
export const validOpening=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
export const reservedCategory=(name:string)=>[...incomeCategories,...expenseCategories].some(c=>c.toLocaleLowerCase("id-ID")===name.toLocaleLowerCase("id-ID"));
export const exactInteger=(v:unknown):v is string=>typeof v==="string"&&/^-?\d+$/.test(v);
export const moneyText=(v:string)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(BigInt(v));
export const walletKindLabel:Record<WalletKind,string>={bank:"Rekening bank",ewallet:"E-wallet",cash:"Tunai",other:"Lainnya"};
export function computeWalletBalances(wallets:Omit<Wallet,"balance">[], transactions:{wallet_id?:number|null;type:TxType;amount:number}[], transfers:Transfer[]) {
  const net=new Map(wallets.map(w=>[w.id,BigInt(w.openingBalance)]));let unallocated=BigInt(0);
  for(const t of transactions){const change=BigInt(t.amount)*(t.type==="income"?BigInt(1):BigInt(-1));if(t.wallet_id!=null&&net.has(t.wallet_id))net.set(t.wallet_id,net.get(t.wallet_id)!+change);else unallocated+=change;}
  for(const t of transfers){if(!net.has(t.fromWalletId)||!net.has(t.toWalletId)||t.fromWalletId===t.toWalletId)throw Error("Transfer tidak valid");net.set(t.fromWalletId,net.get(t.fromWalletId)!-BigInt(t.amount));net.set(t.toWalletId,net.get(t.toWalletId)!+BigInt(t.amount));}
  return {wallets:wallets.map(w=>({...w,balance:net.get(w.id)!.toString()})),unallocated:unallocated.toString(),total:([...net.values()].reduce((a,b)=>a+b,unallocated)).toString()};
}
