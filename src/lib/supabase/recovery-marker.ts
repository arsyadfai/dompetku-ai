import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const RECOVERY_MARKER_COOKIE = "pundira_recovery_marker";
export const RECOVERY_MARKER_SECRET_ENV = "PUNDIRA_RECOVERY_MARKER_SECRET";
export const RECOVERY_MARKER_TTL_SECONDS = 10 * 60;

export type VerifiedRecoveryContext = {
  userId: string;
  sessionId: string;
};

type RecoveryMarkerPayload = {
  v: 1;
  sub: string;
  session_id: string;
  iat: number;
  exp: number;
  jti: string;
};

export type VerifiedRecoveryMarker = VerifiedRecoveryContext & {
  markerIdHash: string;
  expiresAt: number;
};

export function getVerifiedRecoveryContext(
  claims: Record<string, unknown> | null | undefined,
  verifiedUserId: string | null | undefined,
): VerifiedRecoveryContext | null {
  if (!claims || !verifiedUserId || claims.sub !== verifiedUserId) return null;
  const sessionId = claims.session_id;
  if (typeof sessionId !== "string" || !isUuid(sessionId)) return null;
  return { userId: verifiedUserId, sessionId };
}

export function createRecoveryMarker(
  context: VerifiedRecoveryContext,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  ensureDedicatedSecret(secret);
  const payload: RecoveryMarkerPayload = {
    v: 1,
    sub: context.userId,
    session_id: context.sessionId,
    iat: nowSeconds,
    exp: nowSeconds + RECOVERY_MARKER_TTL_SECONDS,
    jti: randomBytes(32).toString("base64url"),
  } as RecoveryMarkerPayload;
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret).update(encodedPayload).digest("base64url");
  return `${encodedPayload}.${signature}`;
}

export function verifyRecoveryMarker(
  marker: string,
  secret: string,
  context: VerifiedRecoveryContext,
  nowSeconds = Math.floor(Date.now() / 1000),
): VerifiedRecoveryMarker | null {
  if (!isDedicatedSecret(secret) || typeof marker !== "string" || marker.length > 2048) return null;
  const parts = marker.split(".");
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]{43}$/.test(parts[1])) return null;

  const expected = createHmac("sha256", secret).update(parts[0]).digest();
  const supplied = Buffer.from(parts[1], "base64url");
  if (
    supplied.length !== expected.length ||
    expected.toString("base64url") !== parts[1] ||
    !timingSafeEqual(supplied, expected)
  ) return null;

  let payload: RecoveryMarkerPayload;
  try {
    payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as RecoveryMarkerPayload;
  } catch {
    return null;
  }
  if (
    payload?.v !== 1 ||
    payload.sub !== context.userId ||
    payload.session_id !== context.sessionId ||
    !isUuid(payload.session_id) ||
    typeof payload.jti !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(payload.jti) ||
    !Number.isSafeInteger(payload.iat) ||
    !Number.isSafeInteger(payload.exp) ||
    payload.iat > nowSeconds + 30 ||
    payload.exp <= nowSeconds ||
    payload.exp - payload.iat !== RECOVERY_MARKER_TTL_SECONDS
  ) return null;

  return {
    userId: payload.sub,
    sessionId: payload.session_id,
    markerIdHash: createHash("sha256").update(payload.jti, "utf8").digest("hex"),
    expiresAt: payload.exp,
  };
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isDedicatedSecret(secret: unknown): secret is string {
  if (
    typeof secret !== "string" ||
    Buffer.byteLength(secret, "utf8") < 32 ||
    secret.trim() !== secret ||
    secret.toLowerCase().startsWith("replace-with-")
  ) return false;
  if (secret.startsWith("sb_secret_") || secret.startsWith("sb_publishable_")) return false;
  const tokenPayload = secret.split(".")[1];
  if (tokenPayload) {
    try {
      const parsed = JSON.parse(Buffer.from(tokenPayload, "base64url").toString("utf8"));
      if (parsed && typeof parsed === "object" && "role" in parsed) return false;
    } catch {
      // A random HMAC secret may contain dots; only reject a parsed service-role JWT.
    }
  }
  return true;
}

export function isValidRecoveryMarkerSecret(secret: unknown): secret is string {
  return isDedicatedSecret(secret);
}

function ensureDedicatedSecret(secret: string): void {
  if (!isDedicatedSecret(secret)) throw new Error(`${RECOVERY_MARKER_SECRET_ENV} must be a separate app secret with at least 32 UTF-8 bytes.`);
}

export type RecoveryCompletionResult = "success" | "invalid" | "password-update-failed" | "session-revoke-failed";

export async function completeRecoveryWithMarker(input: {
  claims: Record<string, unknown> | null | undefined;
  verifiedUserId: string | null | undefined;
  marker: string | null | undefined;
  secret: string;
  nowSeconds?: number;
  consumeMarker: (marker: VerifiedRecoveryMarker) => Promise<boolean>;
  updatePassword: () => Promise<boolean>;
  revokeSession: () => Promise<boolean>;
}): Promise<RecoveryCompletionResult> {
  const context = getVerifiedRecoveryContext(input.claims, input.verifiedUserId);
  const verifiedMarker = input.marker && context
    ? verifyRecoveryMarker(input.marker, input.secret, context, input.nowSeconds)
    : null;
  if (!verifiedMarker) return "invalid";

  let consumed = false;
  try {
    consumed = await input.consumeMarker(verifiedMarker);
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
