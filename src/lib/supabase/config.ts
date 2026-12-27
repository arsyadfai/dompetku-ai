import { isDemoOnly } from "../deployment-mode.ts";

export type SupabasePublicConfig = {
  url: string;
  publishableKey: string;
};

export function getSupabasePublicConfig(
  env: Record<string, string | undefined> = process.env,
): SupabasePublicConfig | null {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !publishableKey) return null;
  if (!publishableKey.startsWith("sb_publishable_") || publishableKey.length === "sb_publishable_".length) return null;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") return null;
    if (publishableKey.length < 16) return null;
    return { url: parsed.origin, publishableKey };
  } catch {
    return null;
  }
}

export function isAuthPoCEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return !isDemoOnly(env) && getSupabasePublicConfig(env) !== null;
}

export function getAuthPoCUnavailableReason(
  env: Record<string, string | undefined> = process.env,
): "demo" | "configuration" | null {
  if (isDemoOnly(env)) return "demo";
  if (!getSupabasePublicConfig(env)) return "configuration";
  return null;
}

export function requireSupabasePublicConfig(): SupabasePublicConfig {
  const config = getSupabasePublicConfig();
  if (!config) throw new Error("Supabase Auth belum dikonfigurasi.");
  return config;
}

export function getAuthSiteUrl(env: Record<string, string | undefined> = process.env): string {
  const value = env.PUNDIRA_SITE_URL?.trim();
  if (!value) throw new Error("PUNDIRA_SITE_URL belum dikonfigurasi.");

  const parsed = new URL(value);
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("PUNDIRA_SITE_URL harus berupa origin tanpa path.");
  }
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") {
    throw new Error("PUNDIRA_SITE_URL harus menggunakan HTTPS.");
  }
  return parsed.origin;
}
