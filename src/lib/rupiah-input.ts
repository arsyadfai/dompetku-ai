// Keep raw digits separate from the display; never round a rupiah amount.
export function parseRupiahInput(value: string): string {
  if (!/^[0-9.]*$/.test(value)) return value;
  return value.replace(/\./g,"").replace(/^0+(?=\d)/,"");
}
export function formatRupiahDigits(value: string): string {
  return /^\d+$/.test(value) ? value.replace(/\B(?=(\d{3})+(?!\d))/g,".") : value;
}
export function rupiahInputError(value: string, allowZero=false, required=true): string {
  if(value==="")return required?"Masukkan nominal rupiah.":"";
  if(!/^\d+$/.test(value))return "Masukkan rupiah bulat, tanpa desimal atau tanda minus.";
  if(!Number.isSafeInteger(Number(value)))return "Nominal melebihi batas yang dapat dicatat.";
  if(!allowZero&&Number(value)===0)return "Nominal harus lebih dari nol.";
  return "";
}
