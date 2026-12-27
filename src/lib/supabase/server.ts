import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createServerCookieAdapter } from "./cookie-adapter";
import { requireSupabasePublicConfig } from "./config";

export async function createServerSupabaseClient() {
  const { url, publishableKey } = requireSupabasePublicConfig();
  const cookieStore = await cookies();

  return createServerClient(url, publishableKey, {
    cookies: createServerCookieAdapter(cookieStore, process.env.NODE_ENV === "production"),
  });
}
