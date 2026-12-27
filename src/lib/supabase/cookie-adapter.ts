import type { CookieOptions } from "@supabase/ssr";

type CookieValue = { name: string; value: string };
type CookieStore = {
  getAll(): CookieValue[];
  set(name: string, value: string, options: CookieOptions): unknown;
};

export function createServerCookieAdapter(cookieStore: CookieStore, isProduction: boolean) {
  return {
    getAll() {
      return cookieStore.getAll();
    },
    setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
      for (const { name, value, options } of cookiesToSet) {
        cookieStore.set(name, value, {
          ...options,
          httpOnly: true,
          secure: isProduction,
          sameSite: "lax",
          path: "/",
        });
      }
    },
  };
}
