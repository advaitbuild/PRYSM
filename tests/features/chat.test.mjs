import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhone, isQuietNow, parseMarkdownLine } from "../../lib/chat.ts";

test("phone normalisation for exact-match discovery", () => {
  assert.equal(normalizePhone("98290 12345"), "+919829012345");
  assert.equal(normalizePhone("+91 98290-12345"), "+919829012345");
  assert.equal(normalizePhone(""), "");
});

test("quiet hours wrap past midnight", () => {
  const profile = { quiet_enabled: true, quiet_start: "22:00", quiet_end: "07:00" };
  assert.equal(isQuietNow(profile, new Date("2026-12-22T23:30:00")), true);
  assert.equal(isQuietNow(profile, new Date("2026-12-22T06:30:00")), true);
  assert.equal(isQuietNow(profile, new Date("2026-12-22T12:00:00")), false);
  assert.equal(isQuietNow({ ...profile, quiet_enabled: false }, new Date("2026-12-22T23:30:00")), false);
});

test("markdown tokens are safe and simple", () => {
  const tokens = parseMarkdownLine("hi **bold** and *calm* `code` https://example.com");
  assert.deepEqual(tokens.map(t => t.kind), ["text", "bold", "text", "italic", "text", "code", "text", "link"]);
  assert.equal(tokens[1].text, "bold");
});
