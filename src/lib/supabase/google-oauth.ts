import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server.js";
import { getFinancialDataMode } from "../financial-data-mode.ts";
import { safeInternalPath } from "./auth-input.ts";
import { getAuthSiteUrl, getSupabasePublicConfig } from "./config.ts";
import { createServerCookieAdapter } from "./cookie-adapter.ts";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
  Pragma: "no-cache",
};
const verifierCookie = "pundira_google_pkce";
type Environment = Record<string, string | undefined>;

function configuration(env: Environment) {
  if (getFinancialDataMode(env) !== "supabase") return null;
  const config = getSupabasePublicConfig(env);
  if (!config) return null;
  try {
    return { ...config, site: getAuthSiteUrl(env) };
  } catch {
    return null;
  }
}

function oauthClient(request: NextRequest, response: NextResponse,
  config: NonNullable<ReturnType<typeof configuration>>) {
  // Keep the short-lived Google verifier separate from email signup/recovery.
  const storageKey = "sb-" + new URL(config.url).hostname.split(".")[0] + "-auth-token";
  const verifierKey = storageKey + "-code-verifier";
  const cookies = createServerCookieAdapter({
    getAll() {
      return request.cookies.getAll()
        .filter(cookie => cookie.name !== verifierKey)
        .map(cookie => cookie.name === verifierCookie ? { ...cookie, name: verifierKey } : cookie);
    },
    set(name, value, options) {
      if (name === verifierKey) {
        response.cookies.set(verifierCookie, value, { ...options, maxAge: value ? 600 : 0 });
      } else {
        response.cookies.set(name, value, options);
      }
    },
  }, process.env.NODE_ENV === "production" || config.site.startsWith("https:"));
  return createServerClient(config.url, config.publishableKey, {
    cookieOptions: { name: storageKey },
    cookies,
  });
}

function unavailable(status: number) {
  return NextResponse.json({ error: "Login Google belum tersedia." }, { status, headers });
}

export async function startGoogleOAuth(request: NextRequest, env: Environment = process.env) {
  const config = configuration(env);
  if (!config) return unavailable(403);
  if (request.headers.get("origin") !== config.site) return unavailable(403);

  try {
    const response = new NextResponse(null, { status: 204, headers });
    const client = oauthClient(request, response, config);
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: config.site + "/auth/callback", skipBrowserRedirect: true },
    });
    if (error || !data.url || !response.cookies.get(verifierCookie)?.value) return unavailable(503);
    const url = new URL(data.url);
    if (url.origin !== config.url || url.pathname !== "/auth/v1/authorize") return unavailable(503);
    response.headers.set("Location", url.href);
    return response;
  } catch {
    return unavailable(503);
  }
}

export async function finishGoogleOAuth(request: NextRequest, env: Environment = process.env) {
  const config = configuration(env);
  if (!config) return unavailable(403);
  const params = request.nextUrl.searchParams;
  const fail = () => NextResponse.redirect(config.site + "/login?oauth=error", { status: 303, headers });
  const code = params.get("code");
  if (params.has("error") || params.has("error_code") || !code?.trim() ||
      params.getAll("code").length !== 1 || !request.cookies.get(verifierCookie)?.value) return fail();

  // Only the dashboard is a valid landing page, never an email recovery route.
  const next = new URL(safeInternalPath(params.get("next")), config.site);
  const destination = next.origin === config.site && next.pathname === "/" ? next.href : config.site + "/";
  // Discard all staged Set-Cookie headers if either verification fails.
  const response = NextResponse.redirect(destination, { status: 303, headers });
  try {
    const client = oauthClient(request, response, config);
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error || !data.session || !data.user) return fail();
    const token = data.session.access_token;
    const [claimsResult, userResult] = await Promise.all([
      client.auth.getClaims(token),
      client.auth.getUser(token),
    ]);
    const claims = claimsResult.data?.claims;
    if (claimsResult.error || userResult.error || !claims ||
        claims.role !== "authenticated" || claims.sub !== data.user.id ||
        userResult.data.user?.id !== data.user.id ||
        typeof claims.session_id !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(claims.session_id)) {
      return fail();
    }
    return response;
  } catch {
    return fail();
  }
}
