"use server";

import { redirect } from "next/navigation";
import { getAuthSiteUrl } from "@/lib/supabase/config";
import { parseCredentials, parseEmail } from "@/lib/supabase/auth-input";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type AuthActionResult = { ok: boolean; message: string };

export async function signUpWithEmail(formData: FormData): Promise<AuthActionResult> {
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
  const credentials = parseCredentials(formData);
  if (!credentials) return { ok: false, message: "Email atau kata sandi tidak valid." };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword(credentials);
  if (error) return { ok: false, message: "Email atau kata sandi tidak valid." };
  return { ok: true, message: "Sesi berhasil dibuat." };
}

export async function requestPasswordRecovery(formData: FormData): Promise<AuthActionResult> {
  const email = parseEmail(formData);
  if (!email) return { ok: false, message: "Masukkan alamat email yang valid." };

  const supabase = await createServerSupabaseClient();
  const redirectTo = `${getAuthSiteUrl()}/auth/confirm?next=%2Freset-password`;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) return { ok: false, message: "Permintaan pemulihan belum dapat diproses." };
  return { ok: true, message: "Jika akun tersedia, instruksi pemulihan akan dikirim ke email." };
}

export async function completePasswordRecovery(formData: FormData): Promise<AuthActionResult> {
  const passwordValue = formData.get("password");
  if (typeof passwordValue !== "string" || passwordValue.length < 8 || passwordValue.length > 128) {
    return { ok: false, message: "Kata sandi baru harus berisi 8–128 karakter." };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !data?.claims?.sub) return { ok: false, message: "Sesi pemulihan tidak valid atau sudah berakhir." };
  const { error } = await supabase.auth.updateUser({ password: passwordValue });
  if (error) return { ok: false, message: "Kata sandi belum dapat diperbarui." };
  return { ok: true, message: "Kata sandi berhasil diperbarui." };
}

export async function signOut(): Promise<never> {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
