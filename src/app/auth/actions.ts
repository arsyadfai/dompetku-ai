"use server";

import { redirect } from "next/navigation";
import { getAuthPoCUnavailableReason, getAuthSiteUrl } from "@/lib/supabase/config";
import { hasRecoveryAuthenticationMethod, parseCredentials, parseEmail } from "@/lib/supabase/auth-input";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type AuthActionResult = { ok: boolean; message: string };
const demoAuthResult: AuthActionResult = { ok: false, message: "Autentikasi dinonaktifkan pada mode demo." };
const configAuthResult: AuthActionResult = { ok: false, message: "Autentikasi belum dikonfigurasi untuk lingkungan ini." };

function unavailableAuthResult(): AuthActionResult | null {
  const reason = getAuthPoCUnavailableReason();
  if (reason === "demo") return demoAuthResult;
  if (reason === "configuration") return configAuthResult;
  return null;
}

export async function signUpWithEmail(formData: FormData): Promise<AuthActionResult> {
  const unavailable = unavailableAuthResult();
  if (unavailable) return unavailable;
  const credentials = parseCredentials(formData);
  if (!credentials) return { ok: false, message: "Periksa kembali email dan kata sandi." };

  const supabase = await createServerSupabaseClient();
  const redirectTo = `${getAuthSiteUrl()}/auth/confirm?next=%2F`;
  const { error } = await supabase.auth.signUp({
    ...credentials,
    options: { emailRedirectTo: redirectTo },
  });
  if (error) return { ok: false, message: "Pendaftaran belum dapat diproses. Periksa konfigurasi email Auth." };
  return { ok: true, message: "Jika pendaftaran diterima, periksa email untuk verifikasi." };
}

export async function signInWithEmail(formData: FormData): Promise<AuthActionResult> {
  const unavailable = unavailableAuthResult();
  if (unavailable) return unavailable;
  const credentials = parseCredentials(formData);
  if (!credentials) return { ok: false, message: "Email atau kata sandi tidak valid." };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword(credentials);
  if (error) return { ok: false, message: "Email atau kata sandi tidak valid." };
  return { ok: true, message: "Sesi berhasil dibuat." };
}

export async function requestPasswordRecovery(formData: FormData): Promise<AuthActionResult> {
  const unavailable = unavailableAuthResult();
  if (unavailable) return unavailable;
  const email = parseEmail(formData);
  if (!email) return { ok: false, message: "Masukkan alamat email yang valid." };

  const supabase = await createServerSupabaseClient();
  const redirectTo = `${getAuthSiteUrl()}/auth/confirm?next=%2Freset-password`;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) return { ok: false, message: "Permintaan pemulihan belum dapat diproses." };
  return { ok: true, message: "Jika akun tersedia, instruksi pemulihan akan dikirim ke email." };
}

export async function completePasswordRecovery(formData: FormData): Promise<AuthActionResult> {
  const unavailable = unavailableAuthResult();
  if (unavailable) return unavailable;
  const passwordValue = formData.get("password");
  if (typeof passwordValue !== "string" || passwordValue.length < 8 || passwordValue.length > 128) {
    return { ok: false, message: "Kata sandi baru harus berisi 8–128 karakter." };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error: claimsError } = await supabase.auth.getClaims();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (
    claimsError ||
    userError ||
    !userData.user ||
    !data?.claims?.sub ||
    !hasRecoveryAuthenticationMethod(data.claims as Record<string, unknown>)
  ) return { ok: false, message: "Sesi pemulihan tidak valid atau sudah berakhir." };
  const { error } = await supabase.auth.updateUser({ password: passwordValue });
  if (error) return { ok: false, message: "Kata sandi belum dapat diperbarui." };
  return { ok: true, message: "Kata sandi berhasil diperbarui." };
}

export async function signOut(): Promise<AuthActionResult> {
  const unavailable = unavailableAuthResult();
  if (unavailable) return unavailable;
  const supabase = await createServerSupabaseClient();
  try {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      return { ok: false, message: "Sesi lokal sudah dihapus, tetapi sesi server belum dipastikan tercabut. Coba keluar lagi." };
    }
  } catch {
    return { ok: false, message: "Keluar belum berhasil. Sesi mungkin masih aktif; silakan coba lagi." };
  }
  redirect("/");
}
