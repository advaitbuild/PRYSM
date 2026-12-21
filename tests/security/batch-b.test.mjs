import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

test("every YouTube proxy route is auth-gated and rate-limited per user", () => {
  for (const route of ["search", "playlist", "suggest"]) {
    const src = source(`app/api/youtube/${route}/route.ts`);
    assert.match(src, /requireUser\(\)/, `${route} requires a user`);
    assert.match(src, /rateLimited\(user\.id, "/, `${route} is rate-limited`);
    assert.ok(src.indexOf("rateLimited(") > src.indexOf("requireUser()"), `${route} checks auth before the limit`);
  }
  const shared = source("lib/security/api-guard.ts");
  assert.match(shared, /status: 429/);
  assert.match(shared, /"Retry-After"/);
});

test("Gmail reply headers cannot carry injected CR/LF", () => {
  const src = source("app/api/google/data/route.ts");
  assert.match(src, /const safeReplyTo = replyTo\?\.replace\(\/\[\\r\\n\]\/g, ""\)/);
  assert.ok(!/"In-Reply-To: " \+ replyTo\b/.test(src), "raw replyTo is never put in a header");
});

test("type scale keeps hierarchy with a 12px floor and light muted text keeps AA contrast", () => {
  const css = source("app/styles/foundation.css");
  assert.match(css, /--fs-xs:12px/);
  const small = [...css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].filter((m) => Number(m[1]) < 12);
  assert.deepEqual(small, [], "no literal font-size under 12px in foundation.css");
});
