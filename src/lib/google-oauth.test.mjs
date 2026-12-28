import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server.js";
import { finishGoogleOAuth, startGoogleOAuth } from "./supabase/google-oauth.ts";

const site = "https://pundira.invalid";
const env = {
  PUNDIRA_PRIVATE_DATA_MODE: "true",
  PUNDIRA_SITE_URL: site,
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local_test",
};
const start = (options = env, origin = site) => startGoogleOAuth(new NextRequest(site + "/auth/google", {
  method: "POST", headers: { origin },
}), options);

function callback(query, verifier, options = env) {
  const request = new NextRequest(site + "/auth/callback?" + query);
  if (verifier) request.cookies.set(verifier.name, verifier.value);
  return finishGoogleOAuth(request, options);
}

function rejected(response) {
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), site + "/login?oauth=error");
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.equal(response.cookies.getAll().length, 0);
}

test("Both routes require private mode and valid config, initiation requires same origin", async () => {
  for (const flags of [{ VERCEL: "1" }, { PUNDIRA_DEMO_ONLY: "true" }, { PUNDIRA_PRIVATE_DATA_MODE: "false" },
    { PUNDIRA_PRIVATE_DATA_MODE: "invalid" }, { PUNDIRA_SITE_URL: "" }, { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" }]) {
    const options = { ...env, ...flags };
    assert.equal((await start(options)).status, 403);
    assert.equal((await callback("code=x", null, options)).status, 403);
  }
  assert.equal((await start(env, "https://other.invalid")).status, 403);
});

test("Google initiation uses Supabase PKCE and a dedicated HttpOnly verifier", async () => {
  const response = await start();
  assert.equal(response.status, 204);
  const url = new URL(response.headers.get("location"));
  assert.equal(url.origin, env.NEXT_PUBLIC_SUPABASE_URL);
  assert.equal(url.pathname, "/auth/v1/authorize");
  assert.equal(url.searchParams.get("provider"), "google");
  assert.equal(url.searchParams.get("redirect_to"), site + "/auth/callback");
  assert.equal(url.searchParams.get("code_challenge_method")?.toLowerCase(), "s256");
  assert.ok(url.searchParams.get("code_challenge"));
  const cookie = response.cookies.get("pundira_google_pkce");
  assert.ok(cookie?.value && cookie.httpOnly && cookie.secure);
  assert.equal(cookie.sameSite, "lax");
  assert.equal(cookie.maxAge, 600);
  assert.match(response.headers.get("cache-control"), /no-store/);
});

test("Cancellation, duplicate or missing code and missing verifier never call Auth", async t => {
  const network = t.mock.method(globalThis, "fetch", async () => Response.error());
  const cookie = (await start()).cookies.get("pundira_google_pkce");
  for (const query of ["", "code=", "code=a&code=b", "error=access_denied&code=a", "error_code=bad&code=a"]) {
    rejected(await callback(query, cookie));
  }
  rejected(await callback("code=abc", null));
  assert.equal(network.mock.callCount(), 0);
});

function stubAuth(t, failure) {
  const user = { id: randomUUID(), app_metadata: { provider: "google" } };
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = {
    sub: user.id, role: "authenticated", session_id: failure === "session" ? null : randomUUID(),
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
  const token = [encode({ alg: "HS256", typ: "JWT" }), encode(claims), encode("fixture")].join(".");
  return t.mock.method(globalThis, "fetch", async url => {
    const path = new URL(url).pathname;
    if (path === "/auth/v1/token") {
      if (failure === "exchange") return Response.json({ message: "expired" }, { status: 400 });
      return Response.json({ access_token: token, refresh_token: randomUUID(), expires_in: 3600, token_type: "bearer", user });
    }
    if (path === "/auth/v1/user") return Response.json(failure === "identity" ? { ...user, id: randomUUID() } : user);
    return Response.json({}, { status: 400 });
  });
}

test("Exchange verifies identity and writes dashboard SSR cookies only on success", async t => {
  const network = stubAuth(t);
  for (const target of ["https://outside.invalid", "//outside.invalid", "/reset-password", "/", "/dashboard"]) {
    const cookie = (await start()).cookies.get("pundira_google_pkce");
    const response = await callback("code=example&next=" + encodeURIComponent(target), cookie);
    assert.equal(response.headers.get("location"), site + "/dashboard");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.match(response.headers.get("cache-control"), /no-store/);
    const session = response.cookies.get("sb-project-auth-token");
    assert.ok(session?.httpOnly && session.secure && session.value);
    assert.equal(response.cookies.get("pundira_google_pkce")?.maxAge, 0);
    assert.equal(response.cookies.has("pundira_recovery_marker"), false);
  }
  const [url, init] = network.mock.calls[0].arguments;
  assert.equal(new URL(url).searchParams.get("grant_type"), "pkce");
  const body = JSON.parse(init.body);
  assert.equal(body.auth_code, "example");
  assert.ok(body.code_verifier);
  assert.ok(network.mock.calls.some(call => new URL(call.arguments[0]).pathname === "/auth/v1/user"));
});

for (const failure of ["exchange", "identity", "session"]) {
  test("No session cookies on failed " + failure + " verification", async t => {
    stubAuth(t, failure);
    const cookie = (await start()).cookies.get("pundira_google_pkce");
    rejected(await callback("code=abc", cookie));
  });
}
