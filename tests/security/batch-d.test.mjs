import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");

test("chat contact details live in own-only table, not profiles", () => {
  const sql = read("supabase/migrations/20261223000001_security_tightening.sql");
  assert.match(sql, /create table if not exists public\.chat_contacts/);
  assert.match(sql, /drop column email_lower/);
  assert.match(sql, /chat_contacts_force_email/);
  assert.match(sql, /recent >= 20/); // discovery rate limit
  assert.match(sql, /not findable/); // opt-in respected on new chats
  assert.match(sql, /grant update \(last_read_at, pinned, archived, muted, draft\)/);
  assert.match(sql, /chat files owner delete/);
  assert.match(sql, /revoke all on public\.%I from anon/);
  const settings = read("components/chat-settings.tsx");
  assert.match(settings, /chat_contacts/);
  assert.doesNotMatch(read("components/chat-view.tsx"), /email_lower/);
});

test("api hardening: headers, fail-closed service role, rate limits", () => {
  const mw = read("middleware.ts");
  assert.match(mw, /Cross-Origin-Opener-Policy/);
  assert.doesNotMatch(mw, /img-src 'self' data: blob: https:",/);
  assert.match(read("lib/supabase/admin.ts"), /Fail closed/);
  assert.match(read("app/api/google/data/route.ts"), /google-data-read/);
  assert.match(read("app/api/csp-report/route.ts"), /rateLimited\(request\)/);
  assert.match(read("app/api/health/route.ts"), /requireConfirmedUser/);
  assert.match(read("app/api/google/callback/route.ts"), /timingSafeEqual/);
});

test("findable by exact email by default, until turned off", () => {
  const sql = read("supabase/migrations/20261223000002_findable_default.sql");
  assert.match(sql, /alter column findable set default true/);
  assert.match(sql, /where not findable_chosen/); // own choice never overridden
  assert.match(sql, /chat_profiles_mark_findable_chosen/);
  assert.match(read("components/chat-view.tsx"), /findable: true/);
  assert.match(read("components/chat-settings.tsx"), /findable: true/); // new profiles start findable; label-only UI
});
