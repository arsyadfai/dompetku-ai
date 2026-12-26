export type Credentials = { email: string; password: string };

export function parseCredentials(input: FormData): Credentials | null {
  const emailValue = input.get("email");
  const passwordValue = input.get("password");
  if (typeof emailValue !== "string" || typeof passwordValue !== "string") return null;

  const email = emailValue.trim().toLowerCase();
  const password = passwordValue;
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    password.length < 8 ||
    password.length > 128
  ) return null;

  return { email, password };
}

export function parseEmail(input: FormData): string | null {
  const value = input.get("email");
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function safeInternalPath(value: string | null, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  try {
    const parsed = new URL(value, "https://pundira.invalid");
    const allowedPaths = new Set(["/", "/dashboard", "/login", "/reset-password"]);
    if (parsed.origin !== "https://pundira.invalid" || !allowedPaths.has(parsed.pathname)) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function hasRecoveryAuthenticationMethod(claims: Record<string, unknown>): boolean {
  const methods = claims.amr;
  return Array.isArray(methods) && methods.some((entry) => {
    if (!entry || typeof entry !== "object") return false;
    return (entry as Record<string, unknown>).method === "recovery";
  });
}
