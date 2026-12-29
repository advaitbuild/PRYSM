import test from "node:test";
import assert from "node:assert/strict";
import { deviceKind, formatSyncTime, changedAreas, presenceLine } from "../../lib/sync-status.ts";

test("device kind from UA and touch width", () => {
  assert.equal(deviceKind("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)"), "Phone");
  assert.equal(deviceKind("Mozilla/5.0 (Macintosh; Intel Mac OS X)"), "Web");
  assert.equal(deviceKind("Mozilla/5.0", 5, 390), "Phone");
  assert.equal(deviceKind("Mozilla/5.0", 5, 1440), "Web");
});

test("sync time label", () => {
  assert.equal(formatSyncTime(null), "");
  assert.equal(formatSyncTime(1000, 2000), "just now");
  assert.match(formatSyncTime(Date.now() - 3600_000), /\d/);
});

test("changed areas deduped and labelled", () => {
  const s = (v) => JSON.stringify(v) ?? "";
  const areas = changedAreas(
    { tasks: [], waterEntries: [], theme: null },
    { tasks: [{ id: 1 }], waterEntries: [{ id: 2 }], waterTargetMl: 3000, theme: null },
    s,
  );
  assert.deepEqual(areas, ["Tasks", "Water"]);
  assert.deepEqual(changedAreas(null, {}, s), []);
});

test("presence line own devices only, stale dropped", () => {
  const now = 1_000_000;
  assert.equal(presenceLine([], "Web", now), "This device · Web");
  assert.equal(presenceLine([{ device: "Phone", at: now - 1000 }], "Web", now), "Phone · active now");
  assert.equal(presenceLine([{ device: "Phone", at: now - 500_000 }], "Web", now), "This device · Web");
});
