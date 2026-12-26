import { NextRequest, NextResponse } from "next/server";
import { getAuthPoCUnavailableReason, getAuthSiteUrl } from "@/lib/supabase/config";
import { safeInternalPath } from "@/lib/supabase/auth-input";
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

  const response = NextResponse.redirect(`${getAuthSiteUrl()}${next}`);
  for (const [name, value] of Object.entries(noStoreHeaders)) response.headers.set(name, value);
  return response;
}
