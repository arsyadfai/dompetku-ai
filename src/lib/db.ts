import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { readTransactionsWithoutAggregate } from "@/lib/financial-precision";

import { getFinancialDataMode } from "@/lib/financial-data-mode";

if (process.env.VERCEL === "1" || getFinancialDataMode() !== "sqlite") throw new Error("SQLite hanya tersedia pada mode lokal.");

const dataDir = path.join(process.cwd(), "data");
mkdirSync(dataDir, { recursive: true });
const globalDb = globalThis as typeof globalThis & { dompetDb?: DatabaseSync };
export const db = globalDb.dompetDb ?? new DatabaseSync(path.join(dataDir, "dompetku.sqlite"));
globalDb.dompetDb = db;
db.exec(`CREATE TABLE IF NOT EXISTS transactions (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 type TEXT NOT NULL CHECK(type IN ('income','expense')),
 amount INTEGER NOT NULL CHECK(amount > 0),
 category TEXT NOT NULL,
 description TEXT NOT NULL,
 date TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`);

// Additive schema: existing transaction rows and IDs are left untouched.
db.exec(`CREATE TABLE IF NOT EXISTS monthly_budgets (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 category TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount > 0),
 month TEXT NOT NULL CHECK(length(month) = 7),
 UNIQUE(category, month)
);
CREATE TABLE IF NOT EXISTS savings_goals (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 target_amount INTEGER NOT NULL CHECK(target_amount > 0),
 target_date TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS savings_contributions (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 goal_id INTEGER NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
 amount INTEGER NOT NULL CHECK(amount > 0),
 date TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_contributions_goal_date ON savings_contributions(goal_id, date, id);
PRAGMA foreign_keys = ON;`);

export type Transaction = { id: number; type: "income" | "expense"; amount: number; category: string; description: string; date: string };
export function listTransactions() {
  return readTransactionsWithoutAggregate(db) as Transaction[];
}
