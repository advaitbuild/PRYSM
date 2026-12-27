import test from "node:test";
import assert from "node:assert/strict";
import { resolveThemeChoice } from "../../lib/theme.ts";

const local = (variant, mode, chosenAt) => ({ variant, mode, chosen: true, chosenAt });

test("a newer theme picked in Settings wins over the older synced choice", () => {
  const saved = { variant: "ivory", mode: "light", chosenAt: 100 };
  const choice = resolveThemeChoice(saved, null, local("sage", "light", 200), true, 300);
  assert.deepEqual(choice, { variant: "sage", mode: "light", chosenAt: 200 });
});

test("a newer synced choice from another device wins over an older local pick", () => {
  const saved = { variant: "ocean", mode: "dark", chosenAt: 500 };
  const choice = resolveThemeChoice(saved, null, local("sage", "light", 200), true, 600);
  assert.deepEqual(choice, saved);
});

test("legacy Settings pick without a timestamp is honoured once and stamped", () => {
  const saved = { variant: "ivory", mode: "light", chosenAt: 100 };
  const choice = resolveThemeChoice(saved, null, local("dawn", "light", 0), true, 999);
  assert.deepEqual(choice, { variant: "dawn", mode: "light", chosenAt: 999 });
});

test("legacy local pick matching the synced choice keeps the synced stamp", () => {
  const saved = { variant: "sage", mode: "dark", chosenAt: 100 };
  const choice = resolveThemeChoice(saved, null, local("sage", "dark", 0), true, 999);
  assert.deepEqual(choice, saved);
});

test("new account does not inherit a previous account's local pick", () => {
  assert.equal(resolveThemeChoice(null, null, local("rose", "light", 200), false, 300), null);
});

test("account cache is used when there is no synced choice yet", () => {
  const cached = { variant: "mist", mode: "light", chosenAt: 150 };
  const choice = resolveThemeChoice(null, cached, { variant: "ivory", mode: "light", chosen: false, chosenAt: 0 }, true, 300);
  assert.deepEqual(choice, cached);
});
