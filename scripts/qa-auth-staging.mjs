import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { getSupabasePublicConfig } from "../src/lib/supabase/config.ts";
import { createAuthQaChildEnv, isAuthQaChildEnvValid } from "../src/lib/supabase/qa-child-env.ts";
import {
  createRecoveryMarker,
  getVerifiedRecoveryContext,
  isValidRecoveryMarkerSecret,
  RECOVERY_MARKER_COOKIE,
  RECOVERY_MARKER_SECRET_ENV,
  verifyRecoveryMarker,
} from "../src/lib/supabase/recovery-marker.ts";

const repoRoot = process.cwd();
const envFilePath = join(repoRoot, ".env.local");
const tokenKeys = [
  "SUPABASE_RLS_TEST_USER_A_TOKEN",
  "SUPABASE_RLS_TEST_USER_B_TOKEN",
  "SUPABASE_RLS_TEST_USER_A_REFRESH_TOKEN",
];
const tokenKeySet = new Set(tokenKeys);
const authKeyName = "SUPABASE_TEST_ADMIN_KEY";
const forbiddenPublicAdminName = "NEXT_PUBLIC_SUPABASE_TEST_ADMIN_KEY";
let nextProcess;
let adminClient;
let originalEnvFile;
let envFileTouched = false;
const createdUserIds = new Set();

function parseEnvFile(source) {
  const values = new Map();
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    let value = match[2];
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values.set(match[1], value);
  }
  return values;
}

function readEnvFile() {
  try {
    return readFileSync(envFilePath, "utf8");
  } catch {
    return "";
  }
}

function getValue(name, entries) {
  return process.env[name] ?? entries.get(name) ?? "";
}

function removeLinesForKeys(source, keys) {
  return source.split(/\r?\n/).filter((line) => {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    return !match || !keys.has(match[1]);
  });
}

function writeEnvEntries(entriesToWrite, removeKeys = new Set()) {
  const current = readEnvFile();
  const newline = current.includes("\r\n") ? "\r\n" : "\n";
  const lines = removeLinesForKeys(current, removeKeys);
  while (lines.length && lines.at(-1) === "") lines.pop();
  for (const [name, value] of Object.entries(entriesToWrite)) lines.push(`${name}=${value}`);
  writeFileSync(envFilePath, lines.join(newline) + newline, "utf8");
  envFileTouched = true;
}

function isServiceRoleKey(value) {
  if (value.startsWith("sb_secret_") && value.length > "sb_secret_".length) return true;
  const payloadPart = value.split(".")[1];
  if (!payloadPart) return false;
  try {
    return JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")).role === "service_role";
  } catch {
    return false;
  }
}

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function reserveLoopbackPort(hostname, port) {
  return new Promise((resolvePromise, rejectPromise) => {
    const probe = createServer();
    probe.once("error", () => rejectPromise(new Error("QA port is already in use; stop the local app and retry.")));
    probe.listen(port, hostname, () => probe.close((error) => error ? rejectPromise(error) : resolvePromise()));
  });
}

async function waitForConfirmRoute(baseUrl) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (nextProcess?.exitCode !== null && nextProcess?.exitCode !== undefined) break;
    try {
      const response = await fetch(`${baseUrl}/auth/confirm?qa_probe=1`, { redirect: "manual" });
      if (response.status === 400) return;
      if (response.status === 403) throw new Error("Auth is guarded by demo mode; staging QA stopped safely.");
      if (response.status === 503) throw new Error("Auth environment is not configured for this local server.");
    } catch (error) {
      if (error instanceof Error && /guarded|not configured/.test(error.message)) throw error;
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 500));
  }
  throw new Error("Local Next auth callback did not become ready.");
}

async function startLocalNext(baseUrl, childEnv, childConfig) {
  const url = new URL(baseUrl);
  ensure(url.protocol === "http:", "Local SSR QA requires an HTTP loopback origin.");
  ensure(url.hostname === "localhost", "PUNDIRA_SITE_URL must use localhost for this isolated QA run.");
  ensure(url.pathname === "/" && !url.search && !url.hash, "PUNDIRA_SITE_URL must be an origin without a path.");
  ensure(Boolean(process.versions.node), "Local callback QA must run under Node.js.");
  ensure(isAuthQaChildEnvValid(childEnv, childConfig), "Validated Supabase child environment was not forwarded correctly.");
  const childProbe = spawnSync(process.execPath, ["-e", [
    "const e = process.env;",
    "const hasRequired = Boolean(e.NEXT_PUBLIC_SUPABASE_URL && e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY && e.PUNDIRA_SITE_URL && e.PUNDIRA_RECOVERY_MARKER_SECRET);",
    "const hasNoAdmin = !e.SUPABASE_TEST_ADMIN_KEY && !e.NEXT_PUBLIC_SUPABASE_TEST_ADMIN_KEY;",
    "const hasNoTokens = !e.SUPABASE_RLS_TEST_USER_A_TOKEN && !e.SUPABASE_RLS_TEST_USER_B_TOKEN && !e.SUPABASE_RLS_TEST_USER_A_REFRESH_TOKEN;",
    "process.exit(process.versions.node && hasRequired && hasNoAdmin && hasNoTokens && e.PUNDIRA_DEMO_ONLY === 'false' ? 0 : 1);",
  ].join(" ")], { cwd: repoRoot, env: childEnv, stdio: "ignore", windowsHide: true });
  ensure(childProbe.status === 0, "Node child environment probe failed; no dummy accounts were created.");
  console.log("PASS local callback child config: Node runtime, required config present, admin key and user tokens excluded.");
  const port = Number(url.port || 80);
  await reserveLoopbackPort(url.hostname, port);

  nextProcess = spawn(process.execPath, [
    "--experimental-sqlite",
    resolve(repoRoot, "node_modules/next/dist/bin/next"),
    "dev",
    "--hostname",
    url.hostname,
    "--port",
    String(port),
  ], { cwd: repoRoot, env: childEnv, stdio: "ignore", windowsHide: true });
  await waitForConfirmRoute(url.origin);
  return url.origin;
}

function cookieJarFromResponse(response) {
  const jar = new Map();
  const setCookieLines = response.headers.getSetCookie();
  for (const line of setCookieLines) {
    const first = line.split(";", 1)[0];
    const separator = first.indexOf("=");
    if (separator < 1) continue;
    jar.set(first.slice(0, separator), first.slice(separator + 1));
  }
  const cookieDetails = setCookieLines.map((line) => {
    const sections = line.split(";").map((section) => section.trim());
    const first = sections[0] ?? "";
    const separator = first.indexOf("=");
    const name = separator > 0 ? first.slice(0, separator) : "<unparsed-cookie>";
    const attributes = new Map(sections.slice(1).map((section) => {
      const equals = section.indexOf("=");
      return equals < 0
        ? [section.toLowerCase(), true]
        : [section.slice(0, equals).toLowerCase(), section.slice(equals + 1)];
    }));
    return {
      name,
      httpOnly: attributes.has("httponly"),
      secure: attributes.has("secure"),
      sameSite: attributes.get("samesite") ?? "absent",
      path: attributes.get("path") ?? "absent",
    };
  });
  return { jar, setCookieLines, cookieDetails };
}

function createSsrClient(url, publishableKey, jar) {
  return createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => [...jar.entries()].map(([name, value]) => ({ name, value })),
      setAll: (cookiesToSet) => {
        for (const { name, value, options } of cookiesToSet) {
          if (options.maxAge === 0 || value === "") jar.delete(name);
          else jar.set(name, value);
        }
      },
    },
  });
}

async function verifyGeneratedLink({ baseUrl, supabaseUrl, publishableKey, recoverySecret, hashedToken, type, nextPath, expectedUserId }) {
  const callbackUrl = new URL("/auth/confirm", baseUrl);
  callbackUrl.searchParams.set("token_hash", hashedToken);
  callbackUrl.searchParams.set("type", type);
  callbackUrl.searchParams.set("next", nextPath);
  ensure(callbackUrl.hostname === "localhost", "Auth callback hostname must remain localhost.");
  const response = await fetch(callbackUrl, { redirect: "manual", cache: "no-store" });
  console.log(`Auth callback ${type}: HTTP ${response.status}; redirect=${response.headers.has("location") ? "present" : "absent"}; cache=${response.headers.get("cache-control") ?? "absent"}.`);
  ensure(response.status === 307, "Generated Auth link did not complete through the Next callback.");
  ensure((response.headers.get("cache-control") ?? "").toLowerCase().includes("no-store"), "Auth callback did not return no-store cache headers.");
  const location = response.headers.get("location");
  ensure(location, "Auth callback did not return a redirect location.");
  const redirectUrl = new URL(location);
  const expectedRedirect = new URL(nextPath, baseUrl);
  console.log(`Auth callback redirect host=${redirectUrl.host}; path=${redirectUrl.pathname}; expectedHost=${expectedRedirect.host}; expectedPath=${expectedRedirect.pathname}.`);
  ensure(redirectUrl.origin === expectedRedirect.origin && redirectUrl.pathname === expectedRedirect.pathname, "Auth callback redirected to an unexpected origin or path.");

  const { jar, setCookieLines, cookieDetails } = cookieJarFromResponse(response);
  for (const cookie of cookieDetails) {
    console.log(`Set-Cookie name=${cookie.name}; HttpOnly=${cookie.httpOnly}; Secure=${cookie.secure}; SameSite=${cookie.sameSite}; Path=${cookie.path}.`);
  }
  const sessionCookies = setCookieLines.filter((line) => /^sb-.+-auth-token(?:\.\d+)?=/i.test(line));
  ensure(sessionCookies.length > 0, "Auth callback did not write Supabase SSR session cookies.");
  const sessionCookieDetails = cookieDetails.filter((cookie) => /^sb-.+-auth-token(?:\.\d+)?$/i.test(cookie.name));
  ensure(sessionCookieDetails.length === sessionCookies.length, "One or more Supabase session cookie chunks could not be parsed.");
  ensure(sessionCookieDetails.every((cookie) => cookie.httpOnly), "A session cookie was not HttpOnly.");
  ensure(sessionCookieDetails.every((cookie) => String(cookie.sameSite).toLowerCase() === "lax"), "A session cookie did not use SameSite=Lax.");
  const chunkNumbers = sessionCookieDetails
    .map(({ name }) => name.match(/\.([0-9]+)$/)?.[1])
    .filter((value) => value !== undefined)
    .map(Number)
    .sort((a, b) => a - b);
  if (chunkNumbers.length) {
    ensure(chunkNumbers.every((number, index) => number === index), "Supabase session cookie chunks are not contiguous from zero.");
  }

  const ssrClient = createSsrClient(supabaseUrl, publishableKey, jar);
  const claimsResult = await ssrClient.auth.getClaims();
  const userResult = await ssrClient.auth.getUser();
  const claimsMatch = !claimsResult.error && claimsResult.data?.claims?.sub === expectedUserId;
  const userMatch = !userResult.error && userResult.data.user?.id === expectedUserId;
  console.log(`SSR verification: claims=${claimsResult.error ? `error:${claimsResult.error.code ?? claimsResult.error.status ?? "unknown"}` : "ok"}; claimsSubjectMatches=${claimsMatch}; getUser=${userResult.error ? `error:${userResult.error.code ?? userResult.error.status ?? "unknown"}` : "ok"}; userMatches=${userMatch}.`);
  ensure(claimsMatch && userMatch, "SSR client could not verify the callback session cookie with getClaims and getUser.");

  const recoveryMarker = jar.get(RECOVERY_MARKER_COOKIE) ?? null;
  const context = getVerifiedRecoveryContext(claimsResult.data?.claims, expectedUserId);
  if (type === "recovery") {
    const markerCookie = cookieDetails.find((cookie) => cookie.name === RECOVERY_MARKER_COOKIE);
    ensure(recoveryMarker && markerCookie, "Recovery callback did not issue the HttpOnly recovery marker cookie.");
    ensure(markerCookie.httpOnly && String(markerCookie.sameSite).toLowerCase() === "lax", "Recovery marker cookie security flags are invalid.");
    ensure(markerCookie.path === "/reset-password", "Recovery marker cookie path is wider than the reset route.");
    ensure(context, "Recovery session claims could not be bound to the verified user.");
    const verifiedMarker = verifyRecoveryMarker(recoveryMarker, recoverySecret, context);
    ensure(verifiedMarker, "Recovery marker HMAC or session binding is invalid.");
    return { client: ssrClient, jar, recoveryMarker, context, verifiedMarker, claims: claimsResult.data.claims };
  } else {
    ensure(!recoveryMarker, "Signup/email callback must not issue a recovery marker.");
  }

  return { client: ssrClient, jar, recoveryMarker, context, claims: claimsResult.data.claims };
}

async function makeLink(type, email, password, redirectTo) {
  const params = { type, email, options: { redirectTo } };
  if (type === "signup") params.password = password;
  const { data, error } = await adminClient.auth.admin.generateLink(params);
  ensure(!error && data?.user?.id && data?.properties?.hashed_token, `Admin ${type} link generation failed.`);
  createdUserIds.add(data.user.id);
  return { userId: data.user.id, hashedToken: data.properties.hashed_token };
}

async function signIn(supabaseUrl, publishableKey, email, password) {
  const client = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  ensure(!error && data.session?.access_token && data.session.refresh_token, "Dummy account password sign-in failed.");
  return { accessToken: data.session.access_token, refreshToken: data.session.refresh_token, client };
}

async function runRlsTests(tokens) {
  await stopLocalNext();
  for (const [name, value] of Object.entries(tokens)) process.env[name] = value;
  writeEnvEntries(tokens, tokenKeySet);

  const testFiles = readdirSync(join(repoRoot, "src/lib"))
    .filter((name) => name.endsWith(".test.mjs"))
    .sort()
    .map((name) => join(repoRoot, "src/lib", name));
  const testEnv = { ...process.env };
  delete testEnv[authKeyName];
  delete testEnv[forbiddenPublicAdminName];
  const child = spawn(process.execPath, ["--experimental-sqlite", "--experimental-strip-types", "--test", ...testFiles], {
    cwd: repoRoot,
    env: testEnv,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let output = "";
  child.stdout.on("data", (chunk) => { output = (output + chunk.toString()).slice(-12000); });
  child.stderr.on("data", () => {});
  const code = await new Promise((resolvePromise, rejectPromise) => {
    child.once("error", rejectPromise);
    child.once("close", resolvePromise);
  });
  if (code !== 0) {
    const summary = output.match(/# tests \d+[\s\S]*?# skipped \d+/)?.[0] ?? "test summary unavailable";
    throw new Error(`Staging regression suite failed: ${summary.replace(/\r?\n/g, "; ")}`);
  }
  const summary = output.match(/# tests \d+[\s\S]*?# skipped \d+/)?.[0] ?? "test summary unavailable";
  console.log(`PASS staging RLS and regression suite: ${summary.replace(/\r?\n/g, "; ")}`);
}

async function cleanup() {
  await stopLocalNext();
  let failedUserCleanup = false;
  if (adminClient) {
    for (const userId of createdUserIds) {
      try {
        const { error } = await adminClient.auth.admin.deleteUser(userId);
        if (error) failedUserCleanup = true;
      } catch {
        failedUserCleanup = true;
      }
    }
  }
  for (const key of tokenKeys) delete process.env[key];
  if (envFileTouched && originalEnvFile !== undefined) writeFileSync(envFilePath, originalEnvFile, "utf8");
  envFileTouched = false;
  if (failedUserCleanup) console.error("Cleanup incomplete: one or more dummy Auth accounts could not be deleted. Inspect staging Auth users before rerunning.");
  return !failedUserCleanup;
}

async function stopLocalNext() {
  if (!nextProcess || nextProcess.exitCode !== null) return;
  nextProcess.kill();
  await new Promise((resolvePromise) => {
    if (nextProcess.exitCode !== null) return resolvePromise();
    nextProcess.once("exit", resolvePromise);
    setTimeout(resolvePromise, 3000).unref();
  });
}

async function main() {
  const source = readEnvFile();
  originalEnvFile = source;
  const entries = parseEnvFile(source);
  ensure(!process.env[forbiddenPublicAdminName] && !entries.has(forbiddenPublicAdminName), "Refusing a public NEXT_PUBLIC admin key configuration.");
  ensure(!process.env.VERCEL, "Refusing staging QA inside a Vercel deployment.");
  const url = getValue("NEXT_PUBLIC_SUPABASE_URL", entries);
  const publishableKey = getValue("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", entries);
  const siteUrl = getValue("PUNDIRA_SITE_URL", entries);
  const adminKey = process.env[authKeyName] ?? entries.get(authKeyName) ?? "";
  const recoverySecret = getValue(RECOVERY_MARKER_SECRET_ENV, entries);
  const supabaseConfig = getSupabasePublicConfig({
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
  });
  ensure(supabaseConfig && siteUrl, "Supabase project URL, sb_publishable_ key, and local site URL are required.");
  ensure(adminKey && isServiceRoleKey(adminKey), "SUPABASE_TEST_ADMIN_KEY must be a Supabase secret/service-role key available only to this script.");
  ensure(adminKey !== publishableKey, "The admin key must not be the public key.");
  ensure(isValidRecoveryMarkerSecret(recoverySecret) && recoverySecret !== adminKey, "A dedicated PUNDIRA_RECOVERY_MARKER_SECRET of at least 32 random bytes is required; it must not be a Supabase key.");
  ensure(tokenKeys.every((key) => !process.env[key] && !entries.has(key)), "Existing RLS QA token variables are present; refusing to overwrite them.");

  const site = new URL(siteUrl);
  ensure(site.hostname === "localhost" && site.protocol === "http:", "PUNDIRA_SITE_URL must point to local HTTP localhost for callback QA.");
  const baseUrl = site.origin;
  const childConfig = {
    supabaseUrl: supabaseConfig.url,
    publishableKey: supabaseConfig.publishableKey,
    siteUrl: baseUrl,
    recoveryMarkerSecret: recoverySecret,
  };
  const nextChildEnv = createAuthQaChildEnv(process.env, childConfig);
  ensure(isAuthQaChildEnvValid(nextChildEnv, childConfig), "Validated local callback child configuration is inconsistent.");
  await reserveLoopbackPort(site.hostname, Number(site.port || 80));

  const originalAdminLine = source.split(/\r?\n/).find((line) => /^\s*(?:export\s+)?SUPABASE_TEST_ADMIN_KEY\s*=/.test(line));
  const hasAdminKeyInFile = Boolean(originalAdminLine);
  if (hasAdminKeyInFile) {
    writeEnvEntries({}, new Set([authKeyName, ...tokenKeySet]));
  }

  const adminEnv = {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  };
  adminClient = createClient(url, adminKey, { auth: adminEnv });

  const nonce = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const emailA = `pundira-qa-${nonce}-a@example.com`;
  const emailB = `pundira-qa-${nonce}-b@example.com`;
  const initialPasswordA = `Qa-${crypto.randomUUID()}-A1!`;
  const passwordB = `Qa-${crypto.randomUUID()}-B1!`;
  const recoveredPasswordA = `Qa-${crypto.randomUUID()}-R2!`;

  try {
    const origin = await startLocalNext(baseUrl, nextChildEnv, childConfig);
    ensure(origin === baseUrl, "Local callback origin changed unexpectedly.");

    const signupA = await makeLink("signup", emailA, initialPasswordA, `${baseUrl}/auth/confirm?next=%2F`);
    const signupB = await makeLink("signup", emailB, passwordB, `${baseUrl}/auth/confirm?next=%2F`);
    const verifiedA = await verifyGeneratedLink({ baseUrl, supabaseUrl: url, publishableKey, recoverySecret, ...signupA, expectedUserId: signupA.userId, type: "signup", nextPath: "/" });
    await verifyGeneratedLink({ baseUrl, supabaseUrl: url, publishableKey, recoverySecret, ...signupB, expectedUserId: signupB.userId, type: "signup", nextPath: "/" });

    const beforeRefresh = await verifiedA.client.auth.getSession();
    ensure(beforeRefresh.data.session?.refresh_token, "SSR cookie did not retain a refresh token.");
    const { data: refreshedA, error: refreshError } = await verifiedA.client.auth.refreshSession();
    ensure(!refreshError && refreshedA.session?.refresh_token, "SSR cookie refresh failed.");
    ensure(refreshedA.session.refresh_token !== beforeRefresh.data.session.refresh_token, "SSR refresh did not rotate the refresh token.");
    const afterRefreshClaims = await verifiedA.client.auth.getClaims();
    ensure(!afterRefreshClaims.error && afterRefreshClaims.data?.claims?.sub === signupA.userId, "SSR cookie was not updated after token refresh.");

    const normalLogin = await signIn(url, publishableKey, emailA, initialPasswordA);
    const normalClaims = await normalLogin.client.auth.getClaims();
    const normalUser = await normalLogin.client.auth.getUser();
    const normalContext = !normalClaims.error && !normalUser.error
      ? getVerifiedRecoveryContext(normalClaims.data.claims, normalUser.data.user?.id)
      : null;
    ensure(normalContext && !verifyRecoveryMarker("tampered", recoverySecret, normalContext), "Ordinary password login unexpectedly passed recovery marker verification.");
    await normalLogin.client.auth.signOut({ scope: "local" });

    const recovery = await makeLink("recovery", emailA, undefined, `${baseUrl}/auth/confirm?next=%2Freset-password`);
    ensure(recovery.userId === signupA.userId, "Recovery link resolved to the wrong dummy account.");
    const recoverySession = await verifyGeneratedLink({ baseUrl, supabaseUrl: url, publishableKey, recoverySecret, ...recovery, type: "recovery", nextPath: "/reset-password", expectedUserId: signupA.userId });
    ensure(verifiedA.context && !verifyRecoveryMarker(recoverySession.recoveryMarker, recoverySecret, verifiedA.context), "Signup OTP session unexpectedly accepted a recovery marker.");
    const recoveryClaims = await recoverySession.client.auth.getClaims();
    ensure(!recoveryClaims.error, "SSR recovery session did not return verified claims.");
    const recoveryUser = await recoverySession.client.auth.getUser();
    ensure(!recoveryUser.error && recoveryUser.data.user?.id === signupA.userId, "Recovery SSR cookie did not resolve the test user.");

    const expiredMarker = createRecoveryMarker(recoverySession.context, recoverySecret, Math.floor(Date.now() / 1000) - 601);
    ensure(!verifyRecoveryMarker(expiredMarker, recoverySecret, recoverySession.context), "Expired HMAC marker was accepted.");
    const [markerPayload, markerSignature] = recoverySession.recoveryMarker.split(".");
    const tamperedMarker = `${markerPayload[0] === "A" ? "B" : "A"}${markerPayload.slice(1)}.${markerSignature}`;
    ensure(!verifyRecoveryMarker(tamperedMarker, recoverySecret, recoverySession.context), "Tampered HMAC marker was accepted.");
    ensure(!verifyRecoveryMarker(recoverySession.recoveryMarker, recoverySecret, normalContext), "Recovery marker was accepted by another session.");

    const { data: markerConsumed, error: markerConsumeError } = await recoverySession.client.rpc("consume_password_recovery_marker", {
      p_marker_id_hash: recoverySession.verifiedMarker.markerIdHash,
      p_expires_at: new Date(recoverySession.verifiedMarker.expiresAt * 1000).toISOString(),
    });
    ensure(!markerConsumeError && markerConsumed === true, "Valid recovery marker could not be consumed.");
    const { data: replayConsumed, error: replayError } = await recoverySession.client.rpc("consume_password_recovery_marker", {
      p_marker_id_hash: recoverySession.verifiedMarker.markerIdHash,
      p_expires_at: new Date(recoverySession.verifiedMarker.expiresAt * 1000).toISOString(),
    });
    ensure(!replayError && replayConsumed === false, "Replayed recovery marker was consumed a second time.");

    const passwordUpdate = await recoverySession.client.auth.updateUser({ password: recoveredPasswordA });
    ensure(!passwordUpdate.error, "Password update from the recovery SSR session failed.");
    const logout = await recoverySession.client.auth.signOut({ scope: "local" });
    ensure(!logout.error, "Recovery SSR session logout failed.");

    const tokensA = await signIn(url, publishableKey, emailA, recoveredPasswordA);
    const tokensB = await signIn(url, publishableKey, emailB, passwordB);
    console.log("PASS recovery marker: HMAC tampering, expiry, and session mismatch rejected; one valid marker consumed; replay denied; new password sign-in succeeded.");
    const tokens = {
      SUPABASE_RLS_TEST_USER_A_TOKEN: tokensA.accessToken,
      SUPABASE_RLS_TEST_USER_B_TOKEN: tokensB.accessToken,
      SUPABASE_RLS_TEST_USER_A_REFRESH_TOKEN: tokensA.refreshToken,
    };
    console.log("PASS generated signup links through Next callback: SSR Set-Cookie, no-store, verified claims.");
    console.log("PASS generated recovery link through Next callback: recovery AMR, verified user, password update, logout.");
    console.log("NOTE admin.generateLink callbacks do not send email; SMTP delivery was not tested.");
    await runRlsTests(tokens);
  } finally {
    await cleanup();
  }
}

main().catch(async (error) => {
  const message = error instanceof Error ? error.message : "Unexpected QA failure.";
  console.error(`Staging Auth QA stopped: ${message}`);
  try { await cleanup(); } catch { console.error("Cleanup encountered an error; inspect the staging test users and .env.local manually."); }
  process.exitCode = 1;
});
