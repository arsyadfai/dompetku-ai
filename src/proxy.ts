import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isAuthPoCEnabled, getSupabasePublicConfig } from "@/lib/supabase/config";
import { forwardSupabaseHeaders } from "@/lib/supabase/proxy-headers";
import { hostedMutationAllowed } from "@/lib/deployment-mode";

export async function proxy(request: NextRequest) {
  if (!hostedMutationAllowed(request.method, request.nextUrl.pathname, request.headers.get("origin"))) {
    return NextResponse.json({ error: "Asal permintaan tidak valid." }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }
  // Keep the portfolio/demo path isolated from Supabase, including on Vercel.
  if (!isAuthPoCEnabled()) return NextResponse.next({ request });
  const config = getSupabasePublicConfig();
  if (!config) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
          });
        }
        forwardSupabaseHeaders(response.headers, headers);
      },
    },
  });

  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/).*)"],
};
