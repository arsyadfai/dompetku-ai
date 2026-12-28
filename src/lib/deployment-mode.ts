/**
 * Vercel is demo-only unless a deliberately provisioned production project has
 * every private-mode prerequisite. Preview deployments can never access data.
 */
type Environment = Record<string, string | undefined>;

export function isHostedPrivateEnabled(env: Environment = process.env): boolean {
  if (env.VERCEL !== "1" || env.VERCEL_ENV !== "production" ||
      env.PUNDIRA_HOSTED_PRIVATE_MODE !== "true" ||
      env.PUNDIRA_DEMO_ONLY !== "false" ||
      env.PUNDIRA_PRIVATE_DATA_MODE !== "true") return false;
  const ref = env.PUNDIRA_PRODUCTION_SUPABASE_REF ?? "";
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  const secret = env.PUNDIRA_RECOVERY_MARKER_SECRET ?? "";
  if (!/^[a-z0-9]{20}$/.test(ref) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key) ||
      key.length < 20 || !/^[a-f0-9]{64}$/i.test(secret)) return false;
  try {
    const api = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    const site = new URL(env.PUNDIRA_SITE_URL ?? "");
    const exactOrigin = (url: URL) => url.protocol === "https:" && !url.username &&
      !url.password && !url.port && url.pathname === "/" && !url.search && !url.hash;
    return exactOrigin(api) && api.hostname === ref + ".supabase.co" && exactOrigin(site) &&
      /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(site.hostname) && site.hostname !== "localhost" &&
      !site.hostname.endsWith(".localhost") && site.hostname !== api.hostname;
  } catch { return false; }
}

/** Unknown demo flag values remain demo-only rather than exposing private data. */
export function isDemoOnly(env: Environment = process.env): boolean {
  const flag = env.PUNDIRA_DEMO_ONLY?.trim().toLowerCase();
  if (Boolean(flag && flag !== "false" && flag !== "0")) return true;
  return env.VERCEL === "1" && !isHostedPrivateEnabled(env);
}

export function demoResponse<T>(data: T, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function demoWriteBlocked() {
  return demoResponse({ error: "Mode demo hanya untuk melihat data contoh. Perubahan data dinonaktifkan." }, 403);
}

/** Hosted mutation requests must originate from the configured application site. */
export function hostedMutationAllowed(method: string, pathname: string, origin: string | null,
  env: Environment = process.env): boolean {
  if (!isHostedPrivateEnabled(env) || !pathname.startsWith("/api/") || method === "GET" || method === "HEAD") return true;
  return origin === new URL(env.PUNDIRA_SITE_URL!).origin;
}
