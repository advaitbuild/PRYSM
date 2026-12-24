import test from "node:test";
import assert from "node:assert/strict";
import { mergeWorkspace, stableStringify } from "../../lib/workspace-merge.ts";

const t = (id, title) => ({ id, title });
const base = { tasks: [t("1", "a"), t("2", "b")], monthlyBudget: 100, keys: ["x"] };

test("stale tab keeps expenses added on another device", () => {
  const local = { ...base, tasks: [t("1", "edited"), t("2", "b")] };
  const remote = { ...base, tasks: [...base.tasks, t("3", "phone")], monthlyBudget: 200 };
  const out = mergeWorkspace(base, local, remote);
  assert.deepEqual(out.tasks.map((x) => x.title), ["edited", "b", "phone"]);
  assert.equal(out.monthlyBudget, 200);
});

test("deletions on either side stick", () => {
  const out = mergeWorkspace(base, { ...base, tasks: [t("2", "b")] }, { ...base, tasks: [t("1", "a")] });
  assert.deepEqual(out.tasks, []);
});

test("string lists merge and an untouched tab takes the cloud copy", () => {
  assert.deepEqual(mergeWorkspace(base, { ...base, keys: ["x", "l"] }, { ...base, keys: ["x", "r"] }).keys, ["x", "l", "r"]);
  const remote = { ...base, monthlyBudget: 5 };
  assert.deepEqual(mergeWorkspace(base, base, remote), remote);
});

test("comparison ignores key order", () => {
  assert.equal(stableStringify({ a: 1, b: 2 }), stableStringify({ b: 2, a: 1 }));
});
