import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGmailBatchBody, parseGmailBatchResponse, GMAIL_BATCH_BOUNDARY } from "../../lib/gmail-batch.ts";

test("gmail batch body carries one metadata GET per message id", () => {
  const body = buildGmailBatchBody(["a1", "b2"]);
  assert.equal((body.match(/GET \/gmail\/v1\/users\/me\/messages\//g) ?? []).length, 2);
  assert.ok(body.includes("Content-ID: <a1>"));
  assert.ok(body.endsWith(`--${GMAIL_BATCH_BOUNDARY}--\r\n`));
});

test("gmail batch response parses parts back by message id", () => {
  const text = [
    `--batch_123`,
    "Content-Type: application/http",
    "Content-ID: <response-a1>",
    "",
    "HTTP/1.1 200 OK",
    "Content-Type: application/json",
    "",
    JSON.stringify({ id: "a1", threadId: "t1", snippet: "hi" }),
    `--batch_123`,
    "Content-Type: application/http",
    "Content-ID: <response-b2>",
    "",
    "HTTP/1.1 200 OK",
    "",
    JSON.stringify({ id: "b2", threadId: "t2", snippet: "yo" }),
    `--batch_123--`,
  ].join("\r\n");
  const parts = parseGmailBatchResponse(text, "multipart/mixed; boundary=batch_123");
  assert.deepEqual(parts.map(p => p.id), ["a1", "b2"]);
  assert.equal(parts[0].payload.snippet, "hi");
});
