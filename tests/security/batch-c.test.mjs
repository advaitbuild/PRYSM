import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

test("APIs require an email-confirmed user", () => {
  assert.match(source("lib/security/api-guard.ts"), /email_confirmed_at/);
  for (const f of ["app/api/weather/route.ts", "app/api/google/data/route.ts", "app/api/youtube/_shared.ts"])
    assert.match(source(f), /requireConfirmedUser/, f);
});
test("gmail send and weather are rate-limited", () => {
  assert.match(source("app/api/google/data/route.ts"), /rateLimited\(user\.id, "gmail-send", 10\)/);
  assert.match(source("app/api/weather/route.ts"), /rateLimited\(user\.id, "weather", 60\)/);
});
test("caches are user-scoped and cleared on sign-out", () => {
  const cache = source("lib/swr-cache.ts");
  assert.match(cache, /setCacheUser/);
  assert.match(cache, /prysm-cache-v2:/);
  assert.match(source("app/page.tsx"), /setCacheUser\(null\);clearAllCaches\(\)/);
  assert.ok(!source("app/page.tsx").includes("prysm-last-user"));
});
test("delete-account requires password re-auth and is rate-limited", () => {
  const fn = source("supabase/functions/delete-account/index.ts");
  assert.match(fn, /signInWithPassword/);
  assert.match(fn, /rateLimited\("user:"/);
  assert.match(source("app/settings/page.tsx"), /deletePassword/);
});
test("google token table hardening migration revokes browser access", () => {
  const sql = source("supabase/migrations/20261221_security_hardening.sql");
  assert.match(sql, /revoke all on public\.google_connections from anon, authenticated/);
  assert.match(sql, /grant .* to service_role/);
});
test("no native month picker remains; playlist cap is honest", () => {
  for (const f of ["app/page.tsx", "components/finance-suite.tsx"])
    assert.ok(!source(f).includes('type="month"'), f);
  assert.match(source("app/api/youtube/playlist/route.ts"), /MAX_TRACKS = 1000/);
  assert.match(source("components/music-player.tsx"), /of \$\{totalCount\} tracks saved/);
});
