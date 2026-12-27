import { createHash, randomBytes } from "node:crypto";
import { hasRecoveryAuthenticationMethod } from "./auth-input.ts";

export const RECOVERY_MARKER_COOKIE = "pundira_recovery_marker";
export const RECOVERY_MARKER_TTL_SECONDS = 10 * 60;

export type VerifiedRecoveryContext = {
  userId: string;
  sessionId: string;
};

export function createRecoveryMarker(): string {
  return randomBytes(32).toString("base64url");
}

export function hashRecoveryMarker(marker: string): string | null {
  if (!/^[A-Za-z0-9_-]{43}$/.test(marker)) return null;
  return createHash("sha256").update(marker, "utf8").digest("hex");
}

export function getVerifiedRecoveryContext(
  claims: Record<string, unknown> | null | undefined,
  verifiedUserId: string | null | undefined,
): VerifiedRecoveryContext | null {
  if (!claims || !verifiedUserId || claims.sub !== verifiedUserId) return null;
  if (!hasRecoveryAuthenticationMethod(claims)) return null;
  const sessionId = claims.session_id;
  if (typeof sessionId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
    return null;
  }
  return { userId: verifiedUserId, sessionId };
}

export type RecoveryCompletionResult = "success" | "invalid" | "password-update-failed" | "session-revoke-failed";

export async function completeRecoveryWithMarker(input: {
  claims: Record<string, unknown> | null | undefined;
  verifiedUserId: string | null | undefined;
  marker: string | null | undefined;
  consumeMarker: (markerHash: string, context: VerifiedRecoveryContext) => Promise<boolean>;
  updatePassword: () => Promise<boolean>;
  revokeSession: () => Promise<boolean>;
}): Promise<RecoveryCompletionResult> {
  const context = getVerifiedRecoveryContext(input.claims, input.verifiedUserId);
  const markerHash = input.marker ? hashRecoveryMarker(input.marker) : null;
  if (!context || !markerHash) return "invalid";

  let consumed = false;
  try {
    consumed = await input.consumeMarker(markerHash, context);
  } catch {
    return "invalid";
  }
  if (!consumed) return "invalid";

  let updated = false;
  try {
    updated = await input.updatePassword();
  } catch {
    return "password-update-failed";
  }
  if (!updated) return "password-update-failed";

  try {
    return await input.revokeSession() ? "success" : "session-revoke-failed";
  } catch {
    return "session-revoke-failed";
  }
}
