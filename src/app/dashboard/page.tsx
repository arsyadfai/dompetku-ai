import { Suspense } from "react";
import Loading from "../loading";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getFinancialDataMode } from "@/lib/financial-data-mode";
import { resolveFinancialBackend } from "@/lib/supabase/financial-request";
import Dashboard from "../dashboard";
import { geminiGuidanceEnabled } from "@/lib/gemini-guidance";

export default function Home() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}

async function Content() {
  await connection();
  const mode = getFinancialDataMode();
  if (mode === "invalid") return <p role="alert">Konfigurasi penyimpanan privat tidak valid.</p>;
  if (mode === "demo" || mode === "sqlite") return <Dashboard privateMode={false} initialDemoMode={mode === "demo"} />;
  const backend = await resolveFinancialBackend();
  if (backend.kind !== "supabase") redirect("/login");
  const { data, error } = await backend.session.client.auth.getUser();
  if (error || !data.user || data.user.id !== backend.session.userId) redirect("/login");
  const user = data.user;
  const providers = Array.isArray(user.app_metadata.providers) ? user.app_metadata.providers : [user.app_metadata.provider];
  const profileName = user.user_metadata?.pundira_display_name ?? user.user_metadata?.full_name ?? user.user_metadata?.name;
  const name = typeof profileName === "string" ? profileName.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").trim().slice(0, 80) : "";
  return <Dashboard privateMode geminiEnabled={geminiGuidanceEnabled()} account={{ name, email: user.email ?? "", verified: Boolean(user.email_confirmed_at), google: providers.includes("google"), emailProvider: providers.includes("email") }} />;
}
