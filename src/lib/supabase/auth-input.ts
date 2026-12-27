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

// https://supabase.com/docs/guides/auth/password-security
const passwordSymbols = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~";

export function passwordChecks(password: string, confirmation: unknown) {
  return [
    { label: "8–128 karakter", met: password.length >= 8 && password.length <= 128 },
    { label: "Satu huruf besar (A–Z)", met: /[A-Z]/.test(password) },
    { label: "Satu huruf kecil (a–z)", met: /[a-z]/.test(password) },
    { label: "Satu angka (0–9)", met: /[0-9]/.test(password) },
    { label: "Satu simbol ASCII, misalnya !, @, #, atau $", met: Array.from(password).some(char => passwordSymbols.includes(char)) },
    { label: "Konfirmasi kata sandi cocok", met: password !== "" && confirmation === password },
  ];
}

export function validNewPassword(password: unknown, confirmation: unknown): password is string {
  return typeof password === "string" && passwordChecks(password, confirmation).every(rule => rule.met);
}
