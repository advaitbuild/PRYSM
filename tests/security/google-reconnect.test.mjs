import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

test("google auth failure force-refreshes once and never leaks the raw Google error", () => {
  const route = read("app/api/google/data/route.ts");
  assert.match(route, /response\.status === 401 && attempt === 0/);
  assert.match(route, /session\.tokens = await refreshTokens/);
  assert.match(route, /google_reconnect_required/);
  assert.doesNotMatch(route, /throw new Error\(message/);
  assert.doesNotMatch(route, /invalid authentication credentials/i);
});

test("gmail shows a clean reconnect card and no false empty inbox on auth failure", () => {
  const gcc = read("components/google-command-centre.tsx");
  assert.match(gcc, /Reconnect Google to continue/);
  assert.match(gcc, /\/api\/google\/connect\?service=/);
  assert.match(gcc, /error \|\| needsReconnect/);
  assert.match(gcc, /\.gcc-search\{height:42px/);
});
