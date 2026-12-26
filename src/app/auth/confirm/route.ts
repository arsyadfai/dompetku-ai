import { NextRequest, NextResponse } from "next/server";
import { getAuthSiteUrl } from "@/lib/supabase/config";
import { safeInternalPath } from "@/lib/supabase/auth-input";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const next = safeInternalPath(request.nextUrl.searchParams.get("next"));
  if (!tokenHash || (type !== "signup" && type !== "email" && type !== "recovery")) {
    return NextResponse.json({ error: "Tautan verifikasi tidak valid atau kedaluwarsa." }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) return NextResponse.json({ error: "Tautan verifikasi tidak valid atau kedaluwarsa." }, { status: 400 });

  const response = NextResponse.redirect(`${getAuthSiteUrl()}${next}`);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
