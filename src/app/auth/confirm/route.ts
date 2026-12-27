import { NextRequest, NextResponse } from "next/server";
import { getAuthPoCUnavailableReason, getAuthSiteUrl } from "@/lib/supabase/config";
import { safeInternalPath } from "@/lib/supabase/auth-input";
import { createRecoveryMarker, isValidRecoveryMarkerSecret, RECOVERY_MARKER_COOKIE, RECOVERY_MARKER_SECRET_ENV, RECOVERY_MARKER_TTL_SECONDS, getVerifiedRecoveryContext, verifyRecoveryMarker } from "@/lib/supabase/recovery-marker";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const noStoreHeaders = { "Cache-Control": "private, no-store, no-cache, max-age=0", Expires: "0", Pragma: "no-cache" };

function runLocalHmacProbe(request: NextRequest) {
  const expectedProbeId = process.env.PUNDIRA_AUTH_QA_HMAC_PROBE_ID;
  if (
    process.env.PUNDIRA_AUTH_QA_HMAC_PROBE !== "true" ||
    request.nextUrl.hostname !== "localhost" ||
    !expectedProbeId ||
    request.headers.get("x-pundira-qa-hmac-probe-id") !== expectedProbeId
  ) return null;

  const secret = process.env[RECOVERY_MARKER_SECRET_ENV] ?? "";
  const secretPresent = Boolean(secret);
  const secretValid = isValidRecoveryMarkerSecret(secret);
  if (!secretValid) {
    return NextResponse.json(
      { ok: false, error: { code: secretPresent ? "recovery_secret_invalid" : "recovery_secret_missing" }, secretPresent, secretValid },
      { status: 503, headers: noStoreHeaders },
    );
  }

  try {
    const context = {
      userId: "11111111-1111-4111-8111-111111111111",
      sessionId: "22222222-2222-4222-8222-222222222222",
    };
    const marker = createRecoveryMarker(context, secret);
    const markerRoundTrip = verifyRecoveryMarker(marker, secret, context) !== null;
    if (!markerRoundTrip) throw new Error("marker verification failed");
    return NextResponse.json({ ok: true, secretPresent, secretValid, markerRoundTrip }, { status: 200, headers: noStoreHeaders });
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "recovery_marker_probe_failed" }, secretPresent, secretValid },
      { status: 503, headers: noStoreHeaders },
    );
  }
}

function recoveryMarkerUnavailable(code: string) {
  console.warn("[auth-confirm] recovery marker failure", {
    code,
    secretPresent: Boolean(process.env[RECOVERY_MARKER_SECRET_ENV]),
    secretValid: isValidRecoveryMarkerSecret(process.env[RECOVERY_MARKER_SECRET_ENV]),
  });
  return NextResponse.json(
    { error: { code, secretPresent: Boolean(process.env[RECOVERY_MARKER_SECRET_ENV]), secretValid: isValidRecoveryMarkerSecret(process.env[RECOVERY_MARKER_SECRET_ENV]) } },
    { status: 503, headers: noStoreHeaders },
  );
}

export async function GET(request: NextRequest) {
  const hmacProbe = runLocalHmacProbe(request);
  if (hmacProbe) return hmacProbe;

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
    return NextResponse.redirect(getAuthSiteUrl() + "/login?invalid=1", { headers: noStoreHeaders });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) {
    return NextResponse.redirect(getAuthSiteUrl() + "/login?invalid=1", { headers: noStoreHeaders });
  }

  const siteUrl = getAuthSiteUrl();
  let redirectPath = "/login?verified=1";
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
  if (type !== "recovery" && data.user) {
    response.cookies.set("pundira_verified", data.user.id, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/login", maxAge: 60,
    });
    response.cookies.set("pundira_next", next, { httpOnly: true, path: "/login", maxAge: 60 });
  }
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
