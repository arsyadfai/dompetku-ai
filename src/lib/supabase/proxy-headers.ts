export function forwardSupabaseHeaders(target: Headers, source?: Record<string, string>): void {
  if (!source) return;
  for (const [name, value] of Object.entries(source)) target.set(name, value);
}
