import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getFinancialDataMode } from "@/lib/financial-data-mode";
import { resolveFinancialBackend } from "@/lib/supabase/financial-request";
import Dashboard from "./dashboard";

export default async function Home() {
  await connection();
  const mode = getFinancialDataMode();
  if (mode === "invalid") return <p role="alert">Konfigurasi penyimpanan privat tidak valid.</p>;
  if (mode === "demo" || mode === "sqlite") return <Dashboard privateMode={false} />;
  const backend = await resolveFinancialBackend();
  if (backend.kind !== "supabase") redirect("/login");
  return <Dashboard privateMode />;
}
