/**
 * Demo mode is server-controlled. Vercel deployments are demo-only while the
 * personal app has no authentication. On another host, set PUNDIRA_DEMO_ONLY=true.
 * Unknown nonempty flag values also opt into demo instead of exposing real data.
 */
export function isDemoOnly(env: Record<string, string | undefined> = process.env): boolean {
  const flag = env.PUNDIRA_DEMO_ONLY?.trim().toLowerCase();
  return env.VERCEL === "1" || Boolean(flag && flag !== "false" && flag !== "0");
}

export function demoResponse<T>(data: T, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function demoWriteBlocked() {
  return demoResponse({ error: "Mode demo hanya untuk melihat data contoh. Perubahan data dinonaktifkan." }, 403);
}
