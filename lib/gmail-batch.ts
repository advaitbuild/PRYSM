// Gmail HTTP batch helpers: fetch metadata for many messages in ONE
// request instead of one request per message (the old inbox N+1).
// https://developers.google.com/gmail/api/guides/batch

export const GMAIL_BATCH_BOUNDARY = "prysm_gmail_batch_boundary";

export function buildGmailBatchBody(ids: string[]): string {
  const parts = ids.map((id) => [
    `--${GMAIL_BATCH_BOUNDARY}`,
    "Content-Type: application/http",
    `Content-ID: <${id}>`,
    "",
    `GET /gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`,
    "",
  ].join("\r\n"));
  return parts.join("\r\n") + `\r\n--${GMAIL_BATCH_BOUNDARY}--\r\n`;
}

type BatchPart = { id: string; payload: Record<string, unknown> };

/** Parse a multipart/mixed Gmail batch response into id -> JSON payload. */
export function parseGmailBatchResponse(text: string, contentType: string): BatchPart[] {
  const boundaryMatch = /boundary="?([^";]+)"?/i.exec(contentType);
  if (!boundaryMatch) return [];
  const boundary = boundaryMatch[1];
  const parts: BatchPart[] = [];
  for (const chunk of text.split(`--${boundary}`)) {
    const trimmed = chunk.trim();
    if (!trimmed || trimmed === "--") continue;
    // Part shape: outer headers, blank line, inner HTTP status + headers,
    // blank line, JSON body. The JSON object is the last {...} block.
    const idMatch = /Content-ID:\s*<?(?:response-)?([^>\s]+)>?/i.exec(chunk);
    const jsonStart = chunk.indexOf("{");
    const jsonEnd = chunk.lastIndexOf("}");
    if (jsonStart === -1 || jsonEnd <= jsonStart) continue;
    try {
      const payload = JSON.parse(chunk.slice(jsonStart, jsonEnd + 1)) as Record<string, unknown>;
      const id = idMatch?.[1] ?? (typeof payload.id === "string" ? payload.id : "");
      if (id) parts.push({ id, payload });
    } catch { /* skip malformed part */ }
  }
  return parts;
}
