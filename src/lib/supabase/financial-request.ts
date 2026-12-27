import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { FinancialPrecisionError } from "../financial-precision.ts";
import { getFinancialDataMode } from "../financial-data-mode.ts";
import { getSupabasePublicConfig } from "./config";
import { createServerSupabaseClient } from "./server";
import { FinancialDataApiError } from "./financial-data-core.ts";

export type PrivateFinancialSession = { client: SupabaseClient; userId: string };
export type FinancialBackendResolution =
  | { kind: "sqlite" }
  | { kind: "supabase"; session: PrivateFinancialSession }
  | { kind: "unavailable"; response: Response };

export function privateJson<T>(data: T, statusOrInit: number | ResponseInit = 200) {
  const init = typeof statusOrInit === "number" ? { status: statusOrInit } : { ...statusOrInit };
  const headers = new Headers(init.headers);
  headers.set("Cache-Control", "private, no-store");
  return Response.json(data, {
    ...init,
    headers,
  });
}

export function financialErrorResponse(error: unknown, fallback = "Permintaan belum dapat diproses.") {
  if (error instanceof FinancialPrecisionError) return privateJson({ error: error.message }, 422);
  if (error instanceof FinancialDataApiError) return privateJson({ error: error.message }, error.status);
  return privateJson({ error: fallback }, 500);
}

export async function resolveFinancialBackend(): Promise<FinancialBackendResolution> {
  const mode = getFinancialDataMode();
  if (mode === "demo") return { kind: "unavailable", response: privateJson({ error: "Mode demo hanya menyediakan data contoh." }, 403) };
  if (mode === "sqlite") return { kind: "sqlite" };
  if (mode === "invalid") return { kind: "unavailable", response: privateJson({ error: "Konfigurasi penyimpanan privat tidak valid." }, 503) };
  if (!getSupabasePublicConfig()) {
    return { kind: "unavailable", response: privateJson({ error: "Konfigurasi penyimpanan privat belum lengkap." }, 503) };
  }

  let client: SupabaseClient;
  try {
    client = await createServerSupabaseClient();
  } catch {
    return { kind: "unavailable", response: privateJson({ error: "Penyimpanan privat belum tersedia." }, 503) };
  }

  try {
    const [{ data: claimsData, error: claimsError }, { data: userData, error: userError }] = await Promise.all([
      client.auth.getClaims(),
      client.auth.getUser(),
    ]);
    const claims = !claimsError ? claimsData?.claims as Record<string, unknown> | undefined : undefined;
    const userId = !userError ? userData.user?.id : undefined;
    if (
      !userId ||
      claims?.sub !== userId ||
      claims.role !== "authenticated" ||
      typeof claims.session_id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(claims.session_id)
    ) {
      return { kind: "unavailable", response: privateJson({ error: "Sesi tidak valid atau sudah berakhir." }, 401) };
    }
    return { kind: "supabase", session: { client, userId } };
  } catch {
    return { kind: "unavailable", response: privateJson({ error: "Sesi tidak dapat diverifikasi." }, 401) };
  }
}
