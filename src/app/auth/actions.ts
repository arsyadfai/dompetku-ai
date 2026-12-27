"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthPoCUnavailableReason, getAuthSiteUrl } from "@/lib/supabase/config";
import { validNewPassword, parseCredentials, parseEmail } from "@/lib/supabase/auth-input";
import { completeRecoveryWithMarker, getVerifiedRecoveryContext, RECOVERY_MARKER_COOKIE, RECOVERY_MARKER_SECRET_ENV } from "@/lib/supabase/recovery-marker";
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
  if (!credentials || !validNewPassword(credentials.password, formData.get("confirm"))) return { ok: false, message: "Periksa kembali email dan kata sandi." };

  const supabase = await createServerSupabaseClient();
  const redirectTo = `${getAuthSiteUrl()}/auth/confirm?next=%2F`;
  const { error } = await supabase.auth.signUp({
    ...credentials,
    options: { emailRedirectTo: redirectTo },
  });
  if (error) return { ok: false, message: "Pendaftaran belum dapat diproses. Coba lagi nanti." };
  return { ok: true, message: "Jika pendaftaran diterima, periksa email untuk verifikasi." };
}

export async function signInWithEmail(formData: FormData): Promise<AuthActionResult> {
  const unavailable = unavailableAuthResult();
  if (unavailable) return unavailable;
  const credentials = parseCredentials(formData);
  if (!credentials) return { ok: false, message: "Email atau kata sandi tidak valid." };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword(credentials);
  if (error?.code === "email_not_confirmed") return { ok: false, message: "Email belum diverifikasi. Periksa kotak masukmu." };
  if (error && (!error.status || error.status >= 500 || error.status === 429)) return { ok: false, message: "Belum bisa masuk. Periksa koneksi dan coba lagi nanti." };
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
  if (!validNewPassword(passwordValue, formData.get("confirm"))) {
    return { ok: false, message: "Lengkapi ketentuan sandi dan konfirmasi." };
  }

  const cookieStore = await cookies();
  const marker = cookieStore.get(RECOVERY_MARKER_COOKIE)?.value ?? null;
  const supabase = await createServerSupabaseClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const claims = !claimsError ? claimsData?.claims as Record<string, unknown> | undefined : undefined;
  const recoveryContext = !userError
    ? getVerifiedRecoveryContext(claims, userData.user?.id)
    : null;

  let result: Awaited<ReturnType<typeof completeRecoveryWithMarker>> = "invalid";
  try {
    result = await completeRecoveryWithMarker({
      claims,
      verifiedUserId: !userError ? userData.user?.id : null,
      marker,
      secret: process.env[RECOVERY_MARKER_SECRET_ENV] ?? "",
      consumeMarker: async (verifiedMarker) => {
        if (!recoveryContext || recoveryContext.userId !== verifiedMarker.userId || recoveryContext.sessionId !== verifiedMarker.sessionId) return false;
        const { data, error } = await supabase.rpc("consume_password_recovery_marker", {
          p_marker_id_hash: verifiedMarker.markerIdHash,
          p_expires_at: new Date(verifiedMarker.expiresAt * 1000).toISOString(),
        });
        return !error && data === true;
      },
      updatePassword: async () => {
        const { error } = await supabase.auth.updateUser({ password: passwordValue });
        return !error;
      },
      revokeSession: async () => {
        const { error } = await supabase.auth.signOut({ scope: "local" });
        return !error;
      },
    });
  } catch {
    result = "invalid";
  } finally {
    cookieStore.set(RECOVERY_MARKER_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/reset-password",
      maxAge: 0,
    });
  }

  if (result === "success") return { ok: true, message: "Kata sandi berhasil diperbarui. Silakan masuk kembali." };
  if (result === "password-update-failed" && recoveryContext) {
    await supabase.auth.signOut({ scope: "local" });
    return { ok: false, message: "Kata sandi belum dapat diperbarui. Sesi pemulihan sudah ditutup; minta tautan baru." };
  }
  if (result === "session-revoke-failed") {
    await supabase.auth.signOut({ scope: "local" });
    return { ok: false, message: "Kata sandi diperbarui, tetapi pencabutan sesi belum dapat dipastikan. Silakan masuk kembali." };
  }
  if (result === "invalid" && recoveryContext) await supabase.auth.signOut({ scope: "local" });
  return { ok: false, message: "Sesi pemulihan tidak valid, kedaluwarsa, atau sudah digunakan." };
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
  redirect("/login?logout=1");
}
