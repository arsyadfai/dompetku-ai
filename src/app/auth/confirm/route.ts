import { NextRequest, NextResponse } from "next/server";
import { getAuthPoCUnavailableReason, getAuthSiteUrl } from "@/lib/supabase/config";
import { safeInternalPath } from "@/lib/supabase/auth-input";
import { createRecoveryMarker, isValidRecoveryMarkerSecret, RECOVERY_MARKER_COOKIE, RECOVERY_MARKER_SECRET_ENV, RECOVERY_MARKER_TTL_SECONDS, getVerifiedRecoveryContext } from "@/lib/supabase/recovery-marker";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const noStoreHeaders = { "Cache-Control": "private, no-store, no-cache, max-age=0", Expires: "0", Pragma: "no-cache" };

function recoveryMarkerUnavailable(code: string) {
  console.warn("[auth-confirm] recovery marker failure", {
    code,
    secretPresent: Boolean(process.env[RECOVERY_MARKER_SECRET_ENV]),
    secretValid: isValidRecoveryMarkerSecret(process.env[RECOVERY_MARKER_SECRET_ENV]),
  });
  return NextResponse.json(
    { error: { code: "recovery_marker_unavailable", message: "Sesi pemulihan belum dapat disiapkan. Silakan minta tautan baru." } },
    { status: 503, headers: noStoreHeaders },
  );
}

export async function GET(request: NextRequest) {
  const unavailable = getAuthPoCUnavailableReason();
  if (unavailable) {
    return NextResponse.json(
      { error: unavailable === "demo" ? "Autentikasi nonaktif pada mode demo." : "Autentikasi belum dikonfigurasi." },
      { status: unavailable === "demo" ? 403 : 503, headers: noStoreHeaders },
    );
  }
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const next = safeInternalPath(request.nextUrl.searchParams.get("next"));
  if (!tokenHash || (type !== "signup" && type !== "email" && type !== "recovery")) {
    return NextResponse.json({ error: "Tautan verifikasi tidak valid atau kedaluwarsa." }, { status: 400, headers: noStoreHeaders });
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) {
    return NextResponse.json({ error: "Tautan verifikasi tidak valid atau kedaluwarsa." }, { status: 400, headers: noStoreHeaders });
  }

  const siteUrl = getAuthSiteUrl();
  let redirectPath = next;
  let recoveryMarker: string | null = null;
  if (type === "recovery") {
    const recoverySecret = process.env[RECOVERY_MARKER_SECRET_ENV] ?? "";
    const secretPresent = Boolean(recoverySecret);
    const secretValid = isValidRecoveryMarkerSecret(recoverySecret);
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const context = !claimsError && !userError
      ? getVerifiedRecoveryContext(claimsData?.claims as Record<string, unknown> | undefined, userData.user?.id)
      : null;
    if (!context) {
      await supabase.auth.signOut({ scope: "local" });
      console.warn("[auth-confirm] recovery marker failure", {
        code: "recovery_session_unverified",
        secretPresent,
        secretValid,
      });
      return NextResponse.json(
        { error: { code: "recovery_session_unverified", message: "Tautan pemulihan tidak valid atau kedaluwarsa." } },
        { status: 400, headers: noStoreHeaders },
      );
    }
    if (!secretValid) {
      await supabase.auth.signOut({ scope: "local" });
      return recoveryMarkerUnavailable(secretPresent ? "recovery_secret_invalid" : "recovery_secret_missing");
    }

    try {
      recoveryMarker = createRecoveryMarker(context, recoverySecret);
    } catch {
      await supabase.auth.signOut({ scope: "local" });
      return recoveryMarkerUnavailable("recovery_marker_signing_failed");
    }
    redirectPath = "/reset-password";
  }

  const response = NextResponse.redirect(`${siteUrl}${redirectPath}`);
  for (const [name, value] of Object.entries(noStoreHeaders)) response.headers.set(name, value);
  if (recoveryMarker) {
    response.cookies.set(RECOVERY_MARKER_COOKIE, recoveryMarker, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/reset-password",
      maxAge: RECOVERY_MARKER_TTL_SECONDS,
    });
  }
  return response;
}
