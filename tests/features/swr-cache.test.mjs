import test from "node:test";
import assert from "node:assert/strict";
import { readCache, writeCache, clearAllCaches, setCacheUser } from "../../lib/swr-cache.ts";

setCacheUser("test-user");
test("cache returns fresh then stale by TTL", () => {
  clearAllCaches();
  writeCache("demo", { ok: true });
  const fresh = readCache("demo", 60_000);
  assert.equal(fresh.value.ok, true);
  assert.equal(fresh.fresh, true);
  const stale = readCache("demo", -1);
  assert.equal(stale.fresh, false);
});

test("clearAllCaches empties memory cache", () => {
  writeCache("demo2", 1);
  clearAllCaches();
  assert.equal(readCache("demo2", 60_000), null);
});

test("switching user wipes the previous user's cache", () => {
  setCacheUser("user-a"); writeCache("secret", 1);
  setCacheUser("user-b");
  assert.equal(readCache("secret", 60_000), null);
  setCacheUser(null);
  assert.equal(readCache("secret", 60_000), null);
});
