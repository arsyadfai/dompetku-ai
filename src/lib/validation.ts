export const categories = ["Penjualan", "Operasional", "Gaji", "Pemasaran", "Transportasi", "Makanan", "Tagihan", "Lainnya"] as const;
export const validMonth = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const validDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export const validAmount = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) > 0;
export async function jsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try { const value: unknown = await request.json(); return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null; } catch { return null; }
}
