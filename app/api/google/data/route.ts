import { NextRequest, NextResponse } from "next/server";
import { googleConnectionsClient } from "@/lib/supabase/admin";
import { decryptGoogleTokens, encryptGoogleTokens } from "@/lib/google-oauth";
import { isSameOriginRequest } from "@/lib/security/request-origin";
import { requireConfirmedUser, rateLimited } from "@/lib/security/api-guard";
import { buildGmailBatchBody, GMAIL_BATCH_BOUNDARY, parseGmailBatchResponse } from "@/lib/gmail-batch";
import { withCircuitBreaker, CircuitOpenError } from "@/lib/circuit-breaker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Tokens = { access_token: string; refresh_token: string; expires_at?: number; scope?: string; token_type?: string };
const API = "https://www.googleapis.com";
// Sheets, Docs and People are served from their own hosts, not www.googleapis.com.
const apiHost = (path: string) =>
  path.startsWith("/v4/spreadsheets") ? "https://sheets.googleapis.com"
  : path.startsWith("/v1/documents") ? "https://docs.googleapis.com"
  : path.startsWith("/v1/people") ? "https://people.googleapis.com"
  : API;

class GoogleReconnectError extends Error {
  code = "google_reconnect_required";
  constructor() { super("Your Google connection has expired. Reconnect to continue."); }
}

async function refreshTokens(userId: string, tokens: Tokens): Promise<Tokens> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Google connection is not configured.");
  let refreshed: Response;
  try {
    refreshed = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: tokens.refresh_token, grant_type: "refresh_token" }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch { throw new Error("Google could not be reached. Try again in a moment."); }
  const result = await refreshed.json().catch(() => ({})) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; token_type?: string };
  if (!refreshed.ok || !result.access_token) throw new GoogleReconnectError();
  const next = { ...tokens, ...result, refresh_token: result.refresh_token ?? tokens.refresh_token, expires_at: Date.now() + (result.expires_in ?? 3600) * 1000 };
  const { error: saveError } = await (await googleConnectionsClient()).from("google_connections").update({ encrypted_tokens: encryptGoogleTokens(next), updated_at: new Date().toISOString() }).eq("user_id", userId);
  if (saveError) throw new Error("Could not securely refresh the Google connection.");
  return next;
}

type GoogleSession = { userId: string; tokens: Tokens };

// Load the encrypted token row ONCE per API request. Previously every
// googleRequest() re-queried google_connections, so a Gmail inbox load
// (list + 20 metadata calls) meant 21 DB queries + 21 Google calls.
async function googleSession(userId: string): Promise<GoogleSession> {
  const { data, error } = await (await googleConnectionsClient()).from("google_connections").select("encrypted_tokens").eq("user_id", userId).maybeSingle();
  if (error || !data?.encrypted_tokens) throw new GoogleReconnectError();
  let tokens: Tokens;
  try { tokens = decryptGoogleTokens<Tokens>(data.encrypted_tokens); }
  catch { throw new GoogleReconnectError(); }
  if (!tokens.refresh_token) throw new GoogleReconnectError();
  if (!tokens.access_token || !tokens.expires_at || tokens.expires_at < Date.now() + 60_000) {
    tokens = await refreshTokens(userId, tokens);
  }
  return { userId, tokens };
}

// One Google HTTP call with the shared session. A token can look unexpired
// locally yet be rejected by Google (revoked, rotated, or granted before a
// scope change): force one refresh and retry before asking the user to
// reconnect — never surface Google's raw error. The refreshed token is kept
// on the session so later calls in the same request reuse it.
async function googleFetch(session: GoogleSession, url: string, init: RequestInit = {}): Promise<Response> {
  for (let attempt = 0; attempt < 2; attempt++) {
    let response: Response;
    try {
      response = await withCircuitBreaker("google", "Google", () => fetch(url, {
        ...init,
        headers: { Authorization: "Bearer " + session.tokens.access_token, ...(init.body ? { "Content-Type": "application/json" } : {}), ...(init.headers ?? {}) },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }), { isFailure: (r: Response) => r.status >= 500 });
    } catch (error) {
      if (error instanceof CircuitOpenError) throw error;
      throw new Error("Google could not be reached. Try again in a moment.");
    }
    if (response.status === 401 && attempt === 0) {
      session.tokens = await refreshTokens(session.userId, session.tokens);
      continue;
    }
    return response;
  }
  throw new GoogleReconnectError();
}

async function googleRequest(session: GoogleSession, path: string, init: RequestInit = {}) {
  const response = await googleFetch(session, apiHost(path) + path, init);
  const contentType = response.headers.get("content-type") ?? "";
  if (path.includes("alt=media") || path.includes("/export?")) {
    if (response.ok) {
      const contentLength = Number(response.headers.get("content-length") ?? 0);
      if (contentLength > 8 * 1024 * 1024) throw new Error("This file is too large to preview in PRYSM. Open it in Google Drive instead.");
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.byteLength > 8 * 1024 * 1024) throw new Error("This file is too large to preview in PRYSM. Open it in Google Drive instead.");
      return { contentBase64: bytes.toString("base64"), mimeType: contentType };
    }
    if (response.status === 401) throw new GoogleReconnectError();
    throw new Error("Google file preview failed.");
  }
  const payload = await response.json().catch(() => ({})) as { error?: { message?: string; status?: string; errors?: { reason?: string }[] } };
  if (response.ok) return payload;
  const reason = payload.error?.errors?.[0]?.reason ?? "";
  const authFailure = response.status === 401 || payload.error?.status === "UNAUTHENTICATED" || reason === "authError";
  if (authFailure || reason === "insufficientPermissions" || /insufficient.*scope/i.test(payload.error?.message ?? "")) {
    throw new GoogleReconnectError();
  }
  if (response.status === 403 || response.status === 429) throw new Error("Google is limiting requests right now. Try again in a few minutes.");
  if (response.status === 404) throw new Error("That item could not be found in Google.");
  throw new Error("Google could not complete that request. Try again.");
}

type GmailMeta = { id: string; threadId: string; snippet?: string; payload?: { headers?: { name: string; value: string }[] }; labelIds?: string[] };

// Metadata for up to 20 messages in ONE Gmail batch request (was one
// googleRequest per message). Returned shape is unchanged.
async function gmailMetadataBatch(session: GoogleSession, ids: string[]): Promise<GmailMeta[]> {
  if (!ids.length) return [];
  const response = await googleFetch(session, "https://gmail.googleapis.com/batch/gmail/v1", {
    method: "POST",
    headers: { "Content-Type": `multipart/mixed; boundary=${GMAIL_BATCH_BOUNDARY}` },
    body: buildGmailBatchBody(ids),
  });
  if (response.status === 401) throw new GoogleReconnectError();
  if (response.status === 403 || response.status === 429) throw new Error("Google is limiting requests right now. Try again in a few minutes.");
  if (!response.ok) throw new Error("Google could not complete that request. Try again.");
  const parts = parseGmailBatchResponse(await response.text(), response.headers.get("content-type") ?? "");
  const byId = new Map(parts.map(part => [part.id, part.payload as GmailMeta & { error?: { status?: string } }]));
  return ids.map(id => {
    const msg = byId.get(id);
    if (!msg || msg.error) {
      if (msg?.error?.status === "UNAUTHENTICATED") throw new GoogleReconnectError();
      throw new Error("Google could not complete that request. Try again.");
    }
    return msg;
  });
}

function googleErrorResponse(error: unknown, fallback: string) {
  if (error instanceof GoogleReconnectError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ error: error instanceof Error ? error.message : fallback }, { status: 400, headers: { "Cache-Control": "no-store" } });
}

function q(value: string | null, fallback: string, max = 300) {
  return (value ?? fallback).trim().slice(0, max);
}
function encodeMime(to: string, subject: string, body: string, threadId?: string, replyTo?: string) {
  const safeTo = to.replace(/[\r\n]/g, "");
  const safeSubject = subject.replace(/[\r\n]+/g, " ");
  const safeReplyTo = replyTo?.replace(/[\r\n]/g, "").slice(0, 998);
  const raw = ["To: " + safeTo, "Subject: " + safeSubject, ...(safeReplyTo ? ["In-Reply-To: " + safeReplyTo, "References: " + safeReplyTo] : []), "MIME-Version: 1.0", 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: 8bit", "", body].join("\r\n");
  return { raw: Buffer.from(raw, "utf8").toString("base64url"), ...(threadId ? { threadId } : {}) };
}

export async function GET(request: NextRequest) {
  const user = await requireConfirmedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limited = rateLimited(user.id, "google-data-read", 120);
  if (limited) return limited;
  const params = request.nextUrl.searchParams;
  const service = q(params.get("service"), "", 20);
  const action = q(params.get("action"), "list", 30);
  try {
    const session = await googleSession(user.id);
    let data: unknown;
    if (service === "calendar" && action === "list") {
      const now = new Date();
      const until = new Date(now.getTime() + 30 * 86400000);
      const url = new URL("/calendar/v3/calendars/primary/events", API);
      url.search = new URLSearchParams({ timeMin: q(params.get("from"), now.toISOString()), timeMax: q(params.get("to"), until.toISOString()), singleEvents: "true", orderBy: "startTime", maxResults: String(Math.min(250, Math.max(1, Number(params.get("maxResults")) || 50))), ...(params.get("q") ? { q: q(params.get("q"), "") } : {}), ...(params.get("pageToken") ? { pageToken: q(params.get("pageToken"), "", 2048) } : {}) }).toString();
      data = await googleRequest(session, url.pathname + url.search);
    } else if (service === "calendar" && action === "get") {
      data = await googleRequest(session, "/calendar/v3/calendars/primary/events/" + encodeURIComponent(q(params.get("id"), "", 256)));
    } else if (service === "gmail" && action === "list") {
      const query = new URLSearchParams({ maxResults: "20", q: params.get("q")?.trim() ? q(params.get("q"), "") : "in:inbox", ...(params.get("pageToken") ? { pageToken: q(params.get("pageToken"), "", 2048) } : {}) });
      const list = await googleRequest(session, "/gmail/v1/users/me/messages?" + query) as { messages?: { id: string; threadId: string }[]; resultSizeEstimate?: number; nextPageToken?: string };
      const metas = await gmailMetadataBatch(session, (list.messages ?? []).slice(0, 20).map(item => item.id));
      const messages = metas.map(msg => {
        const headers = Object.fromEntries((msg.payload?.headers ?? []).map(h => [h.name.toLowerCase(), h.value]));
        return { id: msg.id, threadId: msg.threadId, snippet: msg.snippet ?? "", labels: msg.labelIds ?? [], from: headers.from ?? "", to: headers.to ?? "", subject: headers.subject ?? "(no subject)", date: headers.date ?? "" };
      });
      data = { messages, resultSizeEstimate: list.resultSizeEstimate ?? messages.length, nextPageToken: list.nextPageToken ?? null };
    } else if (service === "gmail" && action === "read") {
      data = await googleRequest(session, "/gmail/v1/users/me/messages/" + encodeURIComponent(q(params.get("id"), "", 256)) + "?format=full");
    } else if (service === "drive" && action === "list") {
      const term = q(params.get("q"), "", 200).replace(/[\\\\'"]/g, " ");
      const query = term ? "name contains '" + term + "' or fullText contains '" + term + "'" : "trashed = false";
      const url = new URL("/drive/v3/files", API);
      url.search = new URLSearchParams({ q: query.includes("trashed") ? query : "(" + query + ") and trashed = false", pageSize: "50", orderBy: "modifiedTime desc", fields: "files(id,name,mimeType,modifiedTime,webViewLink,iconLink,size,description),nextPageToken", ...(params.get("pageToken") ? { pageToken: q(params.get("pageToken"), "", 2048) } : {}) }).toString();
      data = await googleRequest(session, url.pathname + url.search);
    } else if (service === "drive" && action === "get") {
      data = await googleRequest(session, "/drive/v3/files/" + encodeURIComponent(q(params.get("id"), "", 256)) + "?fields=id,name,mimeType,modifiedTime,webViewLink,description,size,webContentLink");
    } else if (service === "drive" && action === "preview") {
      const id = encodeURIComponent(q(params.get("id"), "", 256));
      const mimeType = q(params.get("mimeType"), "text/plain", 100);
      const isGoogleFile = mimeType.startsWith("application/vnd.google-apps.");
      data = await googleRequest(session, isGoogleFile ? "/drive/v3/files/" + id + "/export?mimeType=text/plain" : "/drive/v3/files/" + id + "?alt=media");
    } else if (service === "tasks" && action === "lists") {
      data = await googleRequest(session, "/tasks/v1/users/@me/lists?maxResults=100");
    } else if (service === "tasks" && action === "list") {
      const url = new URL("/tasks/v1/lists/" + encodeURIComponent(q(params.get("listId"), "@default", 256)) + "/tasks", API);
      url.search = new URLSearchParams({ showCompleted: "true", showHidden: "true", maxResults: "100", ...(params.get("pageToken") ? { pageToken: q(params.get("pageToken"), "", 2048) } : {}) }).toString();
      data = await googleRequest(session, url.pathname + url.search);
    } else if (service === "sheets" && action === "list") {
      const url = new URL("/drive/v3/files", API);
      const term = q(params.get("q"), "", 200).replace(/[\\\\'"]/g, " ");
      url.search = new URLSearchParams({ q: "mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false" + (term ? " and name contains '" + term + "'" : ""), pageSize: "50", orderBy: "modifiedTime desc", fields: "files(id,name,mimeType,modifiedTime,webViewLink),nextPageToken", ...(params.get("pageToken") ? { pageToken: q(params.get("pageToken"), "", 2048) } : {}) }).toString();
      data = await googleRequest(session, url.pathname + url.search);
    } else if (service === "sheets" && action === "read") {
      data = await googleRequest(session, "/v4/spreadsheets/" + encodeURIComponent(q(params.get("id"), "", 256)) + "?includeGridData=true&ranges=A1%3AH30");
    } else if (service === "docs" && action === "list") {
      const url = new URL("/drive/v3/files", API);
      const term = q(params.get("q"), "", 200).replace(/[\\\\'"]/g, " ");
      url.search = new URLSearchParams({ q: "mimeType = 'application/vnd.google-apps.document' and trashed = false" + (term ? " and name contains '" + term + "'" : ""), pageSize: "50", orderBy: "modifiedTime desc", fields: "files(id,name,mimeType,modifiedTime,webViewLink),nextPageToken", ...(params.get("pageToken") ? { pageToken: q(params.get("pageToken"), "", 2048) } : {}) }).toString();
      data = await googleRequest(session, url.pathname + url.search);
    } else if (service === "docs" && action === "read") {
      data = await googleRequest(session, "/v1/documents/" + encodeURIComponent(q(params.get("id"), "", 256)));
    } else if (service === "contacts" && action === "list") {
      if (params.get("q")?.trim()) {
        const url = new URL("/v1/people:searchContacts", API);
        url.search = new URLSearchParams({ query: q(params.get("q"), ""), pageSize: "30", readMask: "names,emailAddresses,phoneNumbers,photos", ...(params.get("pageToken") ? { pageToken: q(params.get("pageToken"), "", 2048) } : {}) }).toString();
        const found = await googleRequest(session, url.pathname + url.search) as { results?: { person?: Record<string, unknown> }[]; nextPageToken?: string };
        data = { results: (found.results ?? []).map(result => result.person).filter(Boolean), nextPageToken: found.nextPageToken ?? null };
      } else {
        const url = new URL("/v1/people/me/connections", API);
        url.search = new URLSearchParams({ pageSize: "100", personFields: "names,emailAddresses,phoneNumbers,photos", ...(params.get("pageToken") ? { pageToken: q(params.get("pageToken"), "", 2048) } : {}) }).toString();
        const people = await googleRequest(session, url.pathname + url.search) as { connections?: Record<string, unknown>[]; nextPageToken?: string };
        data = { results: people.connections ?? [], nextPageToken: people.nextPageToken ?? null };
      }
    } else throw new Error("Unsupported Google Workspace action.");
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return googleErrorResponse(error, "Google request failed.");
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const user = await requireConfirmedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limited = rateLimited(user.id, "google-data-write", 60);
  if (limited) return limited;
  try {
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (contentLength > 128 * 1024) {
      return NextResponse.json({ error: "Google Workspace action payload is too large." }, { status: 413 });
    }
    const session = await googleSession(user.id);
    const body = await request.json() as Record<string, unknown>;
    const service = String(body.service ?? "");
    const action = String(body.action ?? "");
    let data: unknown;
    const json = (value: unknown) => JSON.stringify(value);
    if (service === "calendar" && (action === "create" || action === "update")) {
      const event = body.event as Record<string, unknown> | undefined;
      if (!event || typeof event.summary !== "string" || !event.summary.trim()) {
        throw new Error("A calendar event title is required.");
      }
      const start = event.start as Record<string, unknown> | undefined;
      const end = event.end as Record<string, unknown> | undefined;
      const startValue = typeof start?.dateTime === "string" ? Date.parse(start.dateTime) : typeof start?.date === "string" ? Date.parse(start.date + "T00:00:00Z") : NaN;
      const endValue = typeof end?.dateTime === "string" ? Date.parse(end.dateTime) : typeof end?.date === "string" ? Date.parse(end.date + "T00:00:00Z") : NaN;
      if (!Number.isFinite(startValue) || !Number.isFinite(endValue) || endValue <= startValue) {
        throw new Error("The event end must be later than its start.");
      }
      if (action === "update" && !String(body.id ?? "").trim()) throw new Error("A calendar event ID is required for editing.");
      const id = encodeURIComponent(String(body.id ?? ""));
      data = await googleRequest(session, "/calendar/v3/calendars/primary/events" + (action === "update" ? "/" + id : ""), { method: action === "create" ? "POST" : "PATCH", body: json(event) });
    } else if (service === "calendar" && action === "delete") {
      if (!String(body.id ?? "").trim()) throw new Error("A calendar event ID is required for deleting.");
      await googleRequest(session, "/calendar/v3/calendars/primary/events/" + encodeURIComponent(String(body.id)), { method: "DELETE" });
      data = { deleted: true };
    } else if (service === "gmail" && (action === "send" || action === "reply")) {
      const limited = rateLimited(user.id, "gmail-send", 10);
      if (limited) return limited;
      const to = String(body.to ?? "").trim();
      const subject = String(body.subject ?? "").trim();
      const message = String(body.message ?? "").trim();
      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to) || !message) throw new Error("Enter a valid recipient and message.");
      if (message.length > 100_000 || subject.length > 998) throw new Error("Email content is too long.");
      const threadId = action === "reply" ? String(body.threadId ?? "") : "";
      const mime = encodeMime(to, subject, message, threadId || undefined, typeof body.replyTo === "string" ? body.replyTo : undefined);
      data = await googleRequest(session, "/gmail/v1/users/me/messages/send", { method: "POST", body: json(mime) });
    } else if (service === "tasks" && action === "create") {
      const title = String(body.title ?? "").trim();
      if (!title || title.length > 1024) throw new Error("Enter a task title up to 1,024 characters.");
      data = await googleRequest(session, "/tasks/v1/lists/" + encodeURIComponent(String(body.listId ?? "@default")) + "/tasks", { method: "POST", body: json({ title, ...(body.notes ? { notes: String(body.notes) } : {}), ...(body.due ? { due: new Date(String(body.due)).toISOString() } : {}) }) });
    } else if (service === "tasks" && action === "complete") {
      data = await googleRequest(session, "/tasks/v1/lists/" + encodeURIComponent(String(body.listId ?? "@default")) + "/tasks/" + encodeURIComponent(String(body.id ?? "")), { method: "PATCH", body: json({ status: body.done ? "completed" : "needsAction" }) });
    } else throw new Error("Unsupported Google Workspace action.");
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return googleErrorResponse(error, "Google action failed.");
  }
}
