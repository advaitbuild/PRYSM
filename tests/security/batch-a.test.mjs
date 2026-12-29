import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isSameOriginRequest } from "../../lib/security/request-origin.ts";

const source = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const req = (headers) => ({
  url: "https://yprysm.vercel.app/api/google/data",
  headers: { get: (name) => headers[name.toLowerCase()] ?? null },
});

test("same-origin guard accepts matching Origin and rejects cross-site", () => {
  assert.equal(isSameOriginRequest(req({ origin: "https://yprysm.vercel.app" })), true);
  assert.equal(isSameOriginRequest(req({ origin: "https://evil.example" })), false);
  assert.equal(isSameOriginRequest(req({ origin: "not a url" })), false);
});

test("same-origin guard falls back to Referer, then Sec-Fetch-Site, else rejects", () => {
  assert.equal(isSameOriginRequest(req({ referer: "https://yprysm.vercel.app/settings" })), true);
  assert.equal(isSameOriginRequest(req({ referer: "https://evil.example/x" })), false);
  assert.equal(isSameOriginRequest(req({ "sec-fetch-site": "same-origin" })), true);
  assert.equal(isSameOriginRequest(req({ "sec-fetch-site": "cross-site" })), false);
  assert.equal(isSameOriginRequest(req({})), false);
});

test("google POST routes enforce the same-origin guard", () => {
  for (const path of ["app/api/google/data/route.ts", "app/api/google/disconnect/route.ts"]) {
    assert.match(source(path), /isSameOriginRequest\(request\)/, path);
    assert.match(source(path), /status: 403/, path);
  }
});

test("oauth callback only redirects with fixed error codes", () => {
  const callback = source("app/api/google/callback/route.ts");
  assert.match(callback, /return fail\("oauth_failed"\)/);
  assert.doesNotMatch(callback, /fail\(message\)/);
  assert.match(callback, /console\.error\("Google OAuth callback failed:", cause\)/);
});

test("weather route requires a signed-in user", () => {
  const weather = source("app/api/weather/route.ts");
  assert.match(weather, /requireConfirmedUser\(\)/);
  assert.match(weather, /status: 401/);
});

test("signup password minimum is 8, login unchanged", () => {
  assert.match(source("components/auth-panel.tsx"), /minLength=\{mode === "signup" \? 8 : 6\}/);
});

test("vault opener is severed and regexes are single-escaped", () => {
  assert.match(source("components/personal-suite.tsx"), /tab\.opener=null/);
  const gcc = source("components/google-command-centre.tsx");
  assert.equal(gcc.includes('createTextNode("\\\\n")'), false);
  assert.equal(gcc.includes("/\\\\u00a0/"), false);
  assert.equal(source("app/complete-profile/page.tsx").includes("/\\\\s+/g"), false);
});

test("delete-account CORS is an allowlist, not a wildcard", () => {
  const fn = source("supabase/functions/delete-account/index.ts");
  assert.doesNotMatch(fn, /Access-Control-Allow-Origin": "\*"/);
  assert.match(fn, /https:\/\/yprysm\.vercel\.app/);
});

test("theme is applied before paint with the CSP nonce", () => {
  const layout = source("app/layout.tsx");
  assert.match(layout, /x-nonce/);
  assert.match(layout, /prysm-theme-variant/);
  assert.match(layout, /suppressHydrationWarning/);
});
