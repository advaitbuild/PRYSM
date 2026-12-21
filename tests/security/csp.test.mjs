import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const middleware = source("middleware.ts");

test("CSP is enforcing, not report-only, and still reports violations", () => {
  assert.match(middleware, /headers\.set\("Content-Security-Policy", csp\)/);
  assert.doesNotMatch(middleware, /Content-Security-Policy-Report-Only/);
  assert.match(middleware, /report-uri \/api\/csp-report/);
  assert.match(middleware, /Reporting-Endpoints/);
});

test("CSP directives cover everything the app loads", () => {
  for (const directive of [
    "default-src 'self'",
    "'strict-dynamic'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "https://*.supabase.co",
    "wss://*.supabase.co",
    "https://www.youtube-nocookie.com",
    "https://geocoding-api.open-meteo.com",
    "frame-src blob: https://www.youtube-nocookie.com https://www.youtube.com",
    "media-src 'self' blob: data:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "worker-src 'self' blob:",
    "upgrade-insecure-requests",
  ]) assert.ok(middleware.includes(directive), directive);
  // Production must not allow eval; it is gated to development only.
  assert.match(middleware, /isDev \? " 'unsafe-eval'"/);
});

test("Drive PDF preview uses a blob: URL, never a data: iframe", () => {
  const gcc = source("components/google-command-centre.tsx");
  assert.doesNotMatch(gcc, /data:application\/pdf/);
  assert.match(gcc, /URL\.createObjectURL\(new Blob/);
  assert.match(gcc, /URL\.revokeObjectURL/);
});
