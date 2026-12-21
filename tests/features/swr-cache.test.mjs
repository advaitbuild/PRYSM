import test from "node:test";
import assert from "node:assert/strict";
import { readCache, writeCache, clearAllCaches } from "../../lib/swr-cache.ts";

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
