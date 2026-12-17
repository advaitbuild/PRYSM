import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeCspReports, sanitizeCspReport } from "../../lib/security/csp-report.ts";

test("sanitizes legacy CSP reports and removes URL paths and query strings", () => {
  const report = sanitizeCspReport({
    "violated-directive": "script-src",
    "blocked-uri": "https://tracker.example/path?token=secret",
    "source-file": "https://prysm.example/app/page?private=1",
    disposition: "report",
  });
  assert.deepEqual(report, {
    directive: "script-src",
    blocked: "https://tracker.example",
    source: "https://prysm.example",
    disposition: "report",
  });
  assert.equal(JSON.stringify(report).includes("secret"), false);
  assert.equal(JSON.stringify(report).includes("private"), false);
});

test("supports Reporting API envelope bodies", () => {
  const reports = normalizeCspReports([{
    type: "csp-violation",
    body: {
      effectiveDirective: "img-src",
      blockedURL: "data:",
      sourceFile: "inline",
      disposition: "report",
    },
  }]);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].directive, "img-src");
  assert.equal(reports[0].blocked, "data:");
  assert.equal(reports[0].source, "inline");
});

test("supports legacy csp-report envelope", () => {
  const reports = normalizeCspReports({
    "csp-report": { "violated-directive": "style-src", "blocked-uri": "inline" },
  });
  assert.equal(reports.length, 1);
  assert.equal(reports[0].directive, "style-src");
  assert.equal(reports[0].blocked, "inline");
});

test("caps reports at ten and discards invalid entries", () => {
  const reports = normalizeCspReports([
    ...Array.from({ length: 15 }, () => ({ body: { effectiveDirective: "script-src" } })),
    null,
    "invalid",
  ]);
  assert.equal(reports.length, 10);
});

test("truncates untrusted report strings", () => {
  const report = sanitizeCspReport({
    effectiveDirective: "x".repeat(500),
    blockedURL: "z".repeat(200),
    disposition: "d".repeat(100),
  });
  assert.equal(report?.directive.length, 100);
  assert.equal(report?.blocked.length, 80);
  assert.equal(report?.disposition.length, 30);
});
