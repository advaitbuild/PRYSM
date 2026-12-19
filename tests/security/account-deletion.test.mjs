import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const functionSource = await readFile(
  new URL("../../supabase/functions/delete-account/index.ts", import.meta.url),
  "utf8",
);
const settingsSource = await readFile(
  new URL("../../app/settings/page.tsx", import.meta.url),
  "utf8",
);

test("account deletion authenticates the caller and verifies the exact account name", () => {
  assert.match(functionSource, /admin\.auth\.getUser\(token\)/);
  assert.match(functionSource, /admin\.auth\.admin\.signOut\(token\)/);
  assert.match(functionSource, /body\.confirmationName !== accountName/);
  assert.match(functionSource, /admin\.auth\.admin\.deleteUser\(user\.id\)/);
});

test("account deletion removes private vault files and account-owned data first", () => {
  assert.match(functionSource, /prysm-private-documents/);
  assert.match(functionSource, /workspace_backups/);
  assert.match(functionSource, /workspace_state/);
  assert.match(functionSource, /integration_connections/);
  assert.match(functionSource, /payment_methods/);
});

test("the settings UI requires exact-name and separate acknowledgement before deletion", () => {
  assert.match(settingsSource, /deleteName!==accountName/);
  assert.match(settingsSource, /!deleteConfirmed/);
  assert.match(settingsSource, /Delete permanently/);
  assert.doesNotMatch(settingsSource, /settings-signout/);
});
