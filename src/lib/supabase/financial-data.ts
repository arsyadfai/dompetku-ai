import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { attachBudgetSpendingStatus, aggregateBudgetSpendingSafely, toSafeRupiahNumber } from "../financial-precision.ts";
import { formatGoalProgressPercent, getSavingsGoalStatus, type SavingsGoalStatus, type SavingsGoalSummary } from "../savings-goals.ts";
import { validDate, validMonth } from "../validation.ts";
import { FinancialDataApiError, readKeysetPages, safeInteger, throwQueryError } from "./financial-data-core.ts";
export { FinancialDataApiError, readKeysetPages, safeInteger, transactionReadPayload } from "./financial-data-core.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function ownerId(value: unknown, expected: string) {
  if (value !== expected) throw new FinancialDataApiError("Data pemilik tidak cocok dengan sesi.", 500);
}

function rowRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new FinancialDataApiError(`${label} tidak dapat dibaca.`, 502);
  return value;
}

function requireText(value: unknown, label: string): string {
  if (typeof value !== "string") throw new FinancialDataApiError(`${label} tidak dapat dibaca.`, 502);
  return value;
}

type RawTransaction = Record<string, unknown> & { id: unknown; user_id: unknown };
type RawBudget = Record<string, unknown> & { id: unknown; user_id: unknown };
type RawGoal = Record<string, unknown> & { id: unknown; user_id: unknown };
type RawContribution = Record<string, unknown> & { id: unknown; user_id: unknown };

function byIdDescending<T extends { id: number }>(rows: T[]) {
  return rows.sort((a, b) => b.id - a.id);
}

function finalDateOfMonth(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, monthNumber, 0);
  return date.toISOString().slice(0, 10);
}

export async function listOwnedTransactions(client: SupabaseClient, userId: string, dateRange?: { start: string; end: string }) {
  const select = "id,user_id,type,amount,category,description,date,wallet_id";
  const rows = await readKeysetPages<RawTransaction>({
    readMaximum: () => {
      let query = client.from("transactions").select("id").eq("user_id", userId);
      if (dateRange) query = query.gte("date", dateRange.start).lte("date", dateRange.end);
      return query.order("id", { ascending: false }).limit(1).maybeSingle();
    },
    readPage: (afterId, maximumId, limit) => {
      let query = client.from("transactions").select(select).eq("user_id", userId)
        .gt("id", afterId).lte("id", maximumId).order("id", { ascending: true }).limit(limit);
      if (dateRange) query = query.gte("date", dateRange.start).lte("date", dateRange.end);
      return query;
    },
  });

  return rows.map((source) => {
    const row = rowRecord(source, "Transaksi");
    ownerId(row.user_id, userId);
    const type = row.type;
    const date = requireText(row.date, "Tanggal transaksi");
    if ((type !== "income" && type !== "expense") || !validDate(date)) throw new FinancialDataApiError("Data transaksi tidak valid.", 502);
    return {
      id: safeInteger(row.id, "ID transaksi"),
      type: type as "income" | "expense", wallet_id: row.wallet_id == null ? null : safeInteger(row.wallet_id, "ID dompet"),
      amount: safeInteger(row.amount, "Nominal transaksi"),
      category: requireText(row.category, "Kategori transaksi"),
      description: requireText(row.description, "Deskripsi transaksi"),
      date,
    };
  }).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
}

function requireDatabaseRow(value: unknown, label: string) {
  return rowRecord(value, label);
}

export async function createOwnedTransaction(client: SupabaseClient, input: {
  type: "income" | "expense"; amount: number; category: string; description: string; date: string; wallet_id?: number | null;
}) {
  const { data, error } = await client.from("transactions").insert(input).select("id").single();
  if (error) throwQueryError(error, "Transaksi tidak dapat disimpan.");
  return { id: safeInteger(requireDatabaseRow(data, "Transaksi").id, "ID transaksi") };
}

export async function updateOwnedTransaction(client: SupabaseClient, userId: string, id: number, input: {
  type: "income" | "expense"; amount: number; category: string; description: string; date: string; wallet_id?: number | null;
}) {
  const { data, error } = await client.from("transactions").update(input).eq("id", id).eq("user_id", userId).select("id");
  if (error) throwQueryError(error, "Transaksi tidak dapat diperbarui.");
  return Array.isArray(data) && data.length > 0;
}

export async function deleteOwnedTransaction(client: SupabaseClient, userId: string, id: number) {
  const { data, error } = await client.from("transactions").delete().eq("id", id).eq("user_id", userId).select("id");
  if (error) throwQueryError(error, "Transaksi tidak dapat dihapus.");
  return Array.isArray(data) && data.length > 0;
}

export async function listOwnedBudgets(client: SupabaseClient, userId: string, month: string) {
  const rows = await readKeysetPages<RawBudget>({
    readMaximum: () => client.from("monthly_budgets").select("id").eq("user_id", userId).eq("month", month)
      .order("id", { ascending: false }).limit(1).maybeSingle(),
    readPage: (afterId, maximumId, limit) => client.from("monthly_budgets")
      .select("id,user_id,category,amount,month").eq("user_id", userId).eq("month", month)
      .gt("id", afterId).lte("id", maximumId).order("id", { ascending: true }).limit(limit),
  });
  return byIdDescending(rows.map((source) => {
    const row = rowRecord(source, "Anggaran");
    ownerId(row.user_id, userId);
    const rowMonth = requireText(row.month, "Bulan anggaran");
    if (!validMonth(rowMonth)) throw new FinancialDataApiError("Data anggaran tidak valid.", 502);
    return {
      id: safeInteger(row.id, "ID anggaran"),
      category: requireText(row.category, "Kategori anggaran"),
      amount: safeInteger(row.amount, "Nominal anggaran"),
      month: rowMonth,
    };
  })).sort((a, b) => a.category.localeCompare(b.category) || a.id - b.id);
}

export async function ownedBudgetPayload(client: SupabaseClient, userId: string, month: string) {
  const budgets = await listOwnedBudgets(client, userId, month);
  const transactions = await listOwnedTransactions(client, userId, {
    start: `${month}-01`,
    end: finalDateOfMonth(month),
  });
  const spending = aggregateBudgetSpendingSafely(transactions, month);
  return attachBudgetSpendingStatus(budgets, spending);
}

export async function createOwnedBudget(client: SupabaseClient, input: { category: string; amount: number; month: string }) {
  const { data, error } = await client.from("monthly_budgets").insert(input).select("id").single();
  if (error) throwQueryError(error, "Anggaran untuk kategori dan bulan ini sudah ada.");
  return { id: safeInteger(requireDatabaseRow(data, "Anggaran").id, "ID anggaran") };
}

export async function updateOwnedBudget(client: SupabaseClient, userId: string, id: number, input: { category: string; amount: number; month: string }) {
  const { data, error } = await client.from("monthly_budgets").update(input).eq("id", id).eq("user_id", userId).select("id");
  if (error) throwQueryError(error, "Anggaran untuk kategori dan bulan ini sudah ada.");
  return Array.isArray(data) && data.length > 0;
}

export async function deleteOwnedBudget(client: SupabaseClient, userId: string, id: number) {
  const { data, error } = await client.from("monthly_budgets").delete().eq("id", id).eq("user_id", userId).select("id");
  if (error) throwQueryError(error, "Anggaran tidak dapat dihapus.");
  return Array.isArray(data) && data.length > 0;
}

export type FinancialGoal = SavingsGoalSummary;
export type FinancialContribution = { id: number; goalId: number; amount: number; date: string; note: string };

export async function listOwnedGoals(client: SupabaseClient, userId: string, today: string) {
  const goalRows = await readKeysetPages<RawGoal>({
    readMaximum: () => client.from("savings_goals").select("id").eq("user_id", userId).order("id", { ascending: false }).limit(1).maybeSingle(),
    readPage: (afterId, maximumId, limit) => client.from("savings_goals")
      .select("id,user_id,name,target_amount,target_date").eq("user_id", userId)
      .gt("id", afterId).lte("id", maximumId).order("id", { ascending: true }).limit(limit),
  });
  const contributions = await listOwnedContributions(client, userId);
  const byGoal = new Map<number, bigint>();
  for (const contribution of contributions) {
    byGoal.set(contribution.goalId, (byGoal.get(contribution.goalId) ?? BigInt(0)) + BigInt(contribution.amount));
  }
  const goals = goalRows.map((source) => {
    const row = rowRecord(source, "Target tabungan");
    ownerId(row.user_id, userId);
    const id = safeInteger(row.id, "ID target");
    const targetAmount = safeInteger(row.target_amount, "Nominal target");
    const targetDate = requireText(row.target_date, "Tanggal target");
    const name = requireText(row.name, "Nama target");
    if (!validDate(targetDate)) throw new FinancialDataApiError("Tanggal target tidak valid.", 502);
    const saved = toSafeRupiahNumber(byGoal.get(id) ?? BigInt(0), "Total kontribusi target");
    return {
      id, name, targetAmount, targetDate, saved,
      progressPercent: formatGoalProgressPercent(saved, targetAmount),
      status: getSavingsGoalStatus({ saved, targetAmount, targetDate }, today) as SavingsGoalStatus,
      overTarget: Math.max(0, saved - targetAmount),
    } satisfies SavingsGoalSummary;
  }).sort((a, b) => a.targetDate.localeCompare(b.targetDate) || a.id - b.id);
  return { goals, contributions };
}

export async function createOwnedGoal(client: SupabaseClient, input: { name: string; target_amount: number; target_date: string }) {
  const { data, error } = await client.from("savings_goals").insert(input).select("id").single();
  if (error) throwQueryError(error, "Target tabungan tidak dapat disimpan.");
  return { id: safeInteger(requireDatabaseRow(data, "Target tabungan").id, "ID target") };
}

export async function updateOwnedGoal(client: SupabaseClient, userId: string, id: number, input: { name: string; target_amount: number; target_date: string }) {
  const { data, error } = await client.from("savings_goals").update(input).eq("id", id).eq("user_id", userId).select("id");
  if (error) throwQueryError(error, "Target tabungan tidak dapat diperbarui.");
  return Array.isArray(data) && data.length > 0;
}

export async function deleteOwnedGoal(client: SupabaseClient, userId: string, id: number) {
  const { data, error } = await client.from("savings_goals").delete().eq("id", id).eq("user_id", userId).select("id");
  if (error) throwQueryError(error, "Target tabungan tidak dapat dihapus.");
  return Array.isArray(data) && data.length > 0;
}

export async function listOwnedContributions(client: SupabaseClient, userId: string): Promise<FinancialContribution[]> {
  const rows = await readKeysetPages<RawContribution>({
    readMaximum: () => client.from("savings_contributions").select("id").eq("user_id", userId).order("id", { ascending: false }).limit(1).maybeSingle(),
    readPage: (afterId, maximumId, limit) => client.from("savings_contributions")
      .select("id,user_id,goal_id,amount,date,note").eq("user_id", userId)
      .gt("id", afterId).lte("id", maximumId).order("id", { ascending: true }).limit(limit),
  });
  return rows.map((source) => {
    const row = rowRecord(source, "Kontribusi");
    ownerId(row.user_id, userId);
    const date = requireText(row.date, "Tanggal kontribusi");
    if (!validDate(date)) throw new FinancialDataApiError("Tanggal kontribusi tidak valid.", 502);
    return {
      id: safeInteger(row.id, "ID kontribusi"),
      goalId: safeInteger(row.goal_id, "ID target kontribusi"),
      amount: safeInteger(row.amount, "Nominal kontribusi"),
      date,
      note: requireText(row.note, "Catatan kontribusi"),
    };
  }).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
}

export async function createOwnedContribution(client: SupabaseClient, userId: string, input: { goalId: number; amount: number; date: string; note: string }) {
  const { data: goal, error: goalError } = await client.from("savings_goals").select("id")
    .eq("id", input.goalId).eq("user_id", userId).maybeSingle();
  if (goalError) throwQueryError(goalError, "Target tidak dapat diverifikasi.");
  if (!goal) throw new FinancialDataApiError("Target tidak ditemukan.", 404);

  const { data, error } = await client.from("savings_contributions").insert({
    goal_id: input.goalId, amount: input.amount, date: input.date, note: input.note,
  }).select("id").single();
  if (error) throwQueryError(error, "Kontribusi tidak dapat disimpan.");
  return { id: safeInteger(requireDatabaseRow(data, "Kontribusi").id, "ID kontribusi") };
}

export async function updateOwnedContribution(client: SupabaseClient, userId: string, input: {
  id: number; goalId: number; amount: number; date: string; note: string;
}) {
  const { data, error } = await client.from("savings_contributions").update({
    amount: input.amount, date: input.date, note: input.note,
  }).eq("id", input.id).eq("user_id", userId).eq("goal_id", input.goalId).select("id");
  if (error) throwQueryError(error, "Kontribusi tidak dapat diperbarui.");
  return Array.isArray(data) && data.length > 0;
}

export async function deleteOwnedContribution(client: SupabaseClient, userId: string, id: number) {
  const { data, error } = await client.from("savings_contributions").delete().eq("id", id).eq("user_id", userId).select("id");
  if (error) throwQueryError(error, "Kontribusi tidak dapat dihapus.");
  return Array.isArray(data) && data.length > 0;
}
