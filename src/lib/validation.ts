export const categories = ["Penjualan", "Operasional", "Gaji", "Pemasaran", "Transportasi", "Makanan", "Tagihan", "Lainnya"] as const;
export const validMonth = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const validDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export function jakartaToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export const validTransactionDate = (v: unknown, today = jakartaToday()): v is string => validDate(v) && v <= today;
export const validAmount = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) > 0;
export function validTransaction(body: Record<string, unknown>, today = jakartaToday(), allowCustom = false) {
  return (body.type === "income" || body.type === "expense") &&
    validAmount(body.amount) &&
    typeof body.category === "string" && (allowCustom ? body.category.trim() === body.category && body.category.length > 0 && body.category.length <= 40 && !/[\u0000-\u001f\u007f-\u009f]/u.test(body.category) : categories.includes(body.category as typeof categories[number])) &&
    typeof body.description === "string" && body.description.trim().length > 0 && body.description.length <= 160 &&
    validTransactionDate(body.date, today);
}
export async function jsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try { const value: unknown = await request.json(); return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null; } catch { return null; }
}
