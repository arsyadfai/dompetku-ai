import { NextRequest, NextResponse } from "next/server";
import { getAuthPoCUnavailableReason, getAuthSiteUrl } from "@/lib/supabase/config";
import { safeInternalPath } from "@/lib/supabase/auth-input";
import { createRecoveryMarker, RECOVERY_MARKER_COOKIE, RECOVERY_MARKER_TTL_SECONDS, getVerifiedRecoveryContext } from "@/lib/supabase/recovery-marker";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const noStoreHeaders = { "Cache-Control": "private, no-store, no-cache, max-age=0", Expires: "0", Pragma: "no-cache" };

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
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const context = !claimsError && !userError
      ? getVerifiedRecoveryContext(claimsData?.claims as Record<string, unknown> | undefined, userData.user?.id)
      : null;
    if (!context) {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.json({ error: "Tautan pemulihan tidak valid atau kedaluwarsa." }, { status: 400, headers: noStoreHeaders });
    }

    try {
      recoveryMarker = createRecoveryMarker(context, process.env.PUNDIRA_RECOVERY_MARKER_SECRET ?? "");
    } catch {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.json({ error: "Sesi pemulihan belum dapat disiapkan. Silakan minta tautan baru." }, { status: 503, headers: noStoreHeaders });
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
