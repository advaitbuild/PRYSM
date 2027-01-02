import assert from "node:assert/strict";

const baseUrl = (process.env.PRYSM_BASE_URL || "https://yprysm.vercel.app").replace(/\/$/, "");
const request = (path, init) => fetch(new URL(path, baseUrl), { redirect: "manual", ...init });

const health = await request("/api/health");
assert.equal(health.status, 401, "Unauthenticated health requests must be rejected");

const dashboard = await request("/");
assert.equal(dashboard.status, 200, "Public opening page must load for signed-out visitors");

const settings = await request("/settings");
assert.equal(settings.status, 307, "Unauthenticated settings requests must redirect");

const workspace = await request("/workspace");
assert.equal(workspace.status, 307, "Unauthenticated Google Workspace requests must redirect");

const googleStatus = await request("/api/google/status");
assert.equal(googleStatus.status, 401, "Google connection status must require authentication");

const googleData = await request("/api/google/data?service=calendar");
assert.equal(googleData.status, 401, "Google data access must require authentication");

const missingWeatherCoordinates = await request("/api/weather");
assert.equal(missingWeatherCoordinates.status, 401, "Weather requests must require authentication");

const invalidWeatherCoordinates = await request("/api/weather?latitude=91&longitude=0");
assert.equal(invalidWeatherCoordinates.status, 401, "Unauthenticated weather requests must be rejected before coordinate handling");

const login = await request("/login");
assert.ok([200, 307, 308].includes(login.status), "Login route must load or redirect to the opening sign-in panel");
const loginPage = login.status === 200 ? login : dashboard;
const csp = loginPage.headers.get("content-security-policy") || "";
assert.ok(csp.includes("report-uri /api/csp-report"), "Enforcing CSP must include report-uri");
const reporting = loginPage.headers.get("reporting-endpoints") || "";
const expectedReportUrl = new URL("/api/csp-report", baseUrl).toString();
assert.ok(reporting.includes(expectedReportUrl), "Reporting-Endpoints must use the production HTTPS URL");
const html = await loginPage.text();
const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
assert.ok(nonce, "CSP must include a per-request nonce");
assert.ok(html.includes(`nonce="${nonce}"`), "Rendered scripts must receive the matching CSP nonce");

const accepted = await request("/api/csp-report", {
  method: "POST",
  headers: { "content-type": "application/reports+json" },
  body: "[]",
});
assert.equal(accepted.status, 204, "Valid empty CSP report batches must be accepted");

const malformed = await request("/api/csp-report", {
  method: "POST",
  headers: { "content-type": "application/csp-report" },
  body: "{",
});
assert.equal(malformed.status, 400, "Malformed CSP reports must be rejected");

const oversized = await request("/api/csp-report", {
  method: "POST",
  headers: { "content-type": "application/csp-report" },
  body: "x".repeat(17 * 1024),
});
assert.equal(oversized.status, 413, "Oversized CSP reports must be rejected");

console.log(`PRYSM production smoke tests passed for ${baseUrl}`);
