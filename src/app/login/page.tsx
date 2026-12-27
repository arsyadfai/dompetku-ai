import { connection } from "next/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getFinancialDataMode } from "@/lib/financial-data-mode";
import { resolveFinancialBackend } from "@/lib/supabase/financial-request";
import { safeInternalPath } from "@/lib/supabase/auth-input";
import Auth from "../auth/auth";

export default async function Login({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  if (getFinancialDataMode() !== "supabase") redirect("/");
  const query = await searchParams;
  const backend = await resolveFinancialBackend();
  if (backend.kind === "supabase") {
    const jar = await cookies();
    if (query.verified === "1" && jar.get("pundira_verified")?.value === backend.session.userId) {
      return <Auth initial="verified" next={safeInternalPath(jar.get("pundira_next")?.value ?? null)} />;
    }
    redirect("/");
  }
  const error = query.oauth === "error" ? "Login Google belum berhasil. Coba lagi atau gunakan email."
    : query.invalid ? "Tautan tidak valid atau sudah kedaluwarsa. Minta tautan baru."
    : backend.kind === "unavailable" && backend.response.status >= 500 ? "Layanan belum tersedia. Coba lagi nanti." : "";
  return <Auth initial="login" error={error} loggedOut={query.logout === "1"} />;
}
