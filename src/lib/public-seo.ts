import { isHostedPrivateEnabled } from "./deployment-mode.ts";

/** Index only the explicitly launched canonical production marketing page. */
export function publicSeoOrigin(env: Record<string,string|undefined> = process.env): string | null {
  if (env.PUNDIRA_PUBLIC_INDEXING !== "true" || !isHostedPrivateEnabled(env)) return null;
  return new URL(env.PUNDIRA_SITE_URL!).origin;
}
