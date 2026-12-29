import { FinancialPrecisionError, toSafeRupiahNumber } from "../financial-precision.ts";

export const SUPABASE_DATA_PAGE_SIZE = 1000;

export class FinancialDataApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "FinancialDataApiError";
    this.status = status;
  }
}

type DbError = { code?: string } | null;
type PageResult<Row> = { data: Row[] | null; error: DbError };
type MaxResult<Row> = { data: Row | null; error: DbError };

export function throwQueryError(error: DbError, fallback: string): never {
  if (error?.code === "22003") throw new FinancialPrecisionError();
  if (error?.code === "23514") throw new FinancialDataApiError("Kategori atau dompet tidak tersedia.", 400);
  if (error?.code === "23505") throw new FinancialDataApiError(fallback, 409);
  if (error?.code === "23503") throw new FinancialDataApiError("Target atau data terkait tidak ditemukan.", 404);
  if (error?.code === "42501") throw new FinancialDataApiError("Sesi tidak aktif atau akses tidak diizinkan.", 401);
  throw new FinancialDataApiError("Permintaan data keuangan belum dapat diproses.", 500);
}

export function safeInteger(value: unknown, label: string): number {
  let parsed: bigint;
  if (typeof value === "number" && Number.isSafeInteger(value)) parsed = BigInt(value);
  else if (typeof value === "string" && /^\d+$/.test(value)) parsed = BigInt(value);
  else throw new FinancialPrecisionError(`${label} tidak dapat dibaca sebagai integer aman.`);
  if (parsed < BigInt(1)) throw new FinancialPrecisionError(`${label} tidak valid.`);
  return toSafeRupiahNumber(parsed, label);
}

/** Page by immutable ID with a maximum-ID watermark; page order never depends on mutable dates. */
export async function readKeysetPages<Row extends { id: unknown }>(input: {
  readMaximum: () => PromiseLike<MaxResult<{ id: unknown }>>;
  readPage: (afterId: number, maximumId: number, limit: number) => PromiseLike<PageResult<Row>>;
  pageSize?: number;
}): Promise<Row[]> {
  const pageSize = input.pageSize ?? SUPABASE_DATA_PAGE_SIZE;
  const maximumResult = await input.readMaximum();
  if (maximumResult.error) throwQueryError(maximumResult.error, "Data tidak dapat dibaca.");
  if (!maximumResult.data) return [];

  const maximumId = safeInteger(maximumResult.data.id, "ID data");
  let afterId = 0;
  const all: Row[] = [];
  while (afterId < maximumId) {
    const result = await input.readPage(afterId, maximumId, pageSize);
    if (result.error) throwQueryError(result.error, "Data tidak dapat dibaca.");
    const rows = result.data ?? [];
    if (rows.length > pageSize) throw new FinancialDataApiError("Batas halaman data tidak valid.", 502);
    if (rows.length === 0) break;
    for (const row of rows) {
      const id = safeInteger(row.id, "ID data");
      if (id <= afterId || id > maximumId) throw new FinancialDataApiError("Urutan halaman data tidak konsisten.", 502);
      afterId = id;
      all.push(row);
    }
    if (rows.length < pageSize) break;
  }
  return all;
}

export function transactionReadPayload<Transaction extends { type: "income" | "expense"; amount: number }>(transactions: Transaction[]) {
  let income = BigInt(0);
  let expense = BigInt(0);
  for (const transaction of transactions) {
    if (!Number.isSafeInteger(transaction.amount) || transaction.amount <= 0) throw new FinancialPrecisionError("Nominal transaksi bukan integer rupiah yang aman.");
    if (transaction.type === "income") income += BigInt(transaction.amount);
    else expense += BigInt(transaction.amount);
  }
  const aggregate = (value: bigint, label: string) => {
    try { return { value: toSafeRupiahNumber(value, label), error: null }; }
    catch (error) {
      if (error instanceof FinancialPrecisionError) return { value: null, error: error.message };
      throw error;
    }
  };
  return {
    transactions,
    totals: {
      income: aggregate(income, "Total pemasukan"),
      expense: aggregate(expense, "Total pengeluaran"),
    },
  };
}
