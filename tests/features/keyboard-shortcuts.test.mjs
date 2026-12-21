import test from "node:test";
import assert from "node:assert/strict";
import {
  GO_SHORTCUTS,
  SHORTCUT_FOR_VIEW,
  isEditableTarget,
  resolveShortcut,
} from "../../lib/keyboard-shortcuts.ts";

test("g then key navigates, plain n stays new-task", () => {
  const armed = resolveShortcut("g", 0, 1000);
  assert.equal(armed.action.type, "pending-go");
  assert.deepEqual(resolveShortcut("m", armed.pendingGoAt, 1400).action, {
    type: "navigate",
    view: "Music",
  });
  assert.deepEqual(resolveShortcut("n", armed.pendingGoAt, 1400).action, {
    type: "navigate",
    view: "Notes",
  });
  assert.deepEqual(resolveShortcut("n", 0, 1400).action, { type: "new-task" });
});

test("sequence expires and unmapped keys cancel it", () => {
  assert.equal(resolveShortcut("m", 1000, 1000 + 1201).action, null);
  assert.equal(resolveShortcut("x", 1000, 1100).action, null);
  assert.equal(resolveShortcut("x", 1000, 1100).pendingGoAt, 0);
});

test("help and search keys resolve", () => {
  assert.deepEqual(resolveShortcut("?", 0, 0).action, { type: "help" });
  assert.deepEqual(resolveShortcut("/", 0, 0).action, { type: "search" });
  assert.equal(resolveShortcut("q", 0, 0).action, null);
});

test("every sidebar view has a unique shortcut", () => {
  const views = Object.values(GO_SHORTCUTS);
  assert.equal(new Set(views).size, views.length);
  for (const view of ["Overview", "Tasks", "Music", "Calendar", "Finance", "Notes", "Reminders", "Settings"]) {
    assert.ok(SHORTCUT_FOR_VIEW[view], view);
  }
});

test("typing targets are recognised", () => {
  assert.equal(isEditableTarget({ tagName: "INPUT" }), true);
  assert.equal(isEditableTarget({ tagName: "TEXTAREA" }), true);
  assert.equal(isEditableTarget({ tagName: "SELECT" }), true);
  assert.equal(isEditableTarget({ tagName: "DIV", isContentEditable: true }), true);
  assert.equal(
    isEditableTarget({ tagName: "SPAN", closest: () => ({}) }),
    true,
  );
  assert.equal(
    isEditableTarget({ tagName: "BUTTON", closest: () => null }),
    false,
  );
  assert.equal(isEditableTarget(null), false);
});
