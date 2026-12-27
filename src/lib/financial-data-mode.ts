import { isDemoOnly } from "./deployment-mode.ts";

export type FinancialDataMode = "demo" | "sqlite" | "supabase" | "invalid";

export function getFinancialDataMode(
  env: Record<string, string | undefined> = process.env,
): FinancialDataMode {
  if (isDemoOnly(env)) return "demo";

  const value = env.PUNDIRA_PRIVATE_DATA_MODE?.trim().toLowerCase();
  if (!value || value === "false" || value === "0") return "sqlite";
  if (value === "true" || value === "1") return "supabase";
  return "invalid";
}
