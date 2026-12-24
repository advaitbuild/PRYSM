import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

test("missing-index migration adds only audited indexes", () => {
  const sql = read("supabase/migrations/20261224_missing_indexes.sql");
  for (const name of [
    "payment_methods_owner_created_idx",
    "chat_conversations_last_message_idx",
    "chat_messages_live_conv_idx",
    "chat_messages_reply_to_idx",
    "chat_message_edits_message_idx",
    "chat_starred_user_idx",
    "chat_blocks_blocked_idx",
    "chat_contacts_phone_suffix_idx",
  ]) assert.match(sql, new RegExp("create index if not exists " + name));
  // No re-adding indexes that already exist / were deliberately dropped.
  assert.doesNotMatch(sql, /create index if not exists (workspace_backups|chat_members_user|tasks_owner)/);
});

test("shared cache holds only public YouTube data with expiry", () => {
  const shared = read("app/api/youtube/_shared.ts");
  assert.match(shared, /unstable_cache/);
  assert.match(shared, /revalidate: 6 \* 60 \* 60/);
  const suggest = read("app/api/youtube/suggest/route.ts");
  assert.match(suggest, /unstable_cache/);
  assert.match(suggest, /revalidate: 30 \* 60/);
  // Auth/user routes stay no-store, never shared-cached.
  assert.doesNotMatch(read("app/api/google/data/route.ts"), /unstable_cache/);
  assert.doesNotMatch(read("app/api/weather/route.ts"), /unstable_cache/);
});

test("place search cache is per-user client cache with long expiry", () => {
  const weather = read("components/weather-header.tsx");
  assert.match(weather, /PLACE_CACHE_TTL_MS = 30 \* 24/);
  assert.match(weather, /readCache<PlaceSuggestion\[\]>/);
});
