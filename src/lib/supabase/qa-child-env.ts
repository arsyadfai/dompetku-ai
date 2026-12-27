export type AuthQaChildConfig = {
  supabaseUrl: string;
  publishableKey: string;
  siteUrl: string;
  recoveryMarkerSecret: string;
  probeId: string;
  distDir: string;
  secretFromEnvFile?: boolean;
};

const adminVariableNames = ["SUPABASE_TEST_ADMIN_KEY", "NEXT_PUBLIC_SUPABASE_TEST_ADMIN_KEY"] as const;
const testTokenVariableNames = [
  "SUPABASE_RLS_TEST_USER_A_TOKEN",
  "SUPABASE_RLS_TEST_USER_B_TOKEN",
  "SUPABASE_RLS_TEST_USER_A_REFRESH_TOKEN",
] as const;

export function createAuthQaChildEnv(
  parentEnv: Record<string, string | undefined>,
  config: AuthQaChildConfig,
): Record<string, string | undefined> {
  const childEnv = { ...parentEnv };
  for (const name of [...adminVariableNames, ...testTokenVariableNames]) delete childEnv[name];
  childEnv.NEXT_PUBLIC_SUPABASE_URL = config.supabaseUrl;
  childEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = config.publishableKey;
  childEnv.PUNDIRA_SITE_URL = config.siteUrl;
  childEnv.PUNDIRA_RECOVERY_MARKER_SECRET = config.recoveryMarkerSecret;
  childEnv.PUNDIRA_DEMO_ONLY = "false";
  childEnv.PUNDIRA_AUTH_QA_HMAC_PROBE = "true";
  childEnv.PUNDIRA_AUTH_QA_HMAC_PROBE_ID = config.probeId;
  childEnv.PUNDIRA_AUTH_QA_DIST_DIR = config.distDir;
  delete childEnv.PUNDIRA_AUTH_QA_HMAC_SECRET_FROM_ENV_FILE;
  return childEnv;
}

export function isAuthQaChildEnvValid(
  env: Record<string, string | undefined>,
  config: AuthQaChildConfig,
): boolean {
  return env.NEXT_PUBLIC_SUPABASE_URL === config.supabaseUrl &&
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY === config.publishableKey &&
    env.PUNDIRA_SITE_URL === config.siteUrl &&
    (config.secretFromEnvFile
      ? !env.PUNDIRA_RECOVERY_MARKER_SECRET && env.PUNDIRA_AUTH_QA_HMAC_SECRET_FROM_ENV_FILE === "true"
      : env.PUNDIRA_RECOVERY_MARKER_SECRET === config.recoveryMarkerSecret) &&
    env.PUNDIRA_DEMO_ONLY === "false" &&
    env.PUNDIRA_AUTH_QA_HMAC_PROBE === "true" &&
    env.PUNDIRA_AUTH_QA_HMAC_PROBE_ID === config.probeId &&
    env.PUNDIRA_AUTH_QA_DIST_DIR === config.distDir &&
    /^\.next-auth-qa-[a-z0-9-]+$/.test(config.distDir) &&
    adminVariableNames.every((name) => !env[name]) &&
    testTokenVariableNames.every((name) => !env[name]);
}
