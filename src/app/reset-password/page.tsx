import { Suspense } from "react";
import Loading from "../loading";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getFinancialDataMode } from "@/lib/financial-data-mode";
import { RECOVERY_MARKER_COOKIE } from "@/lib/supabase/recovery-marker";
import Auth from "../auth/auth";

export default function ResetPassword() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}

async function Content() {
  await connection();
  if (getFinancialDataMode() !== "supabase") redirect("/");
  if (!(await cookies()).has(RECOVERY_MARKER_COOKIE)) {
    return <Auth initial="forgot" error="Tautan pemulihan tidak valid atau kedaluwarsa. Minta tautan baru." />;
  }
  return <Auth initial="reset" />;
}
