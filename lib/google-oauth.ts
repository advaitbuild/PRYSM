import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const GOOGLE_SERVICES = {
  calendar: { label: "Google Calendar", scopes: ["https://www.googleapis.com/auth/calendar.events"] },
  gmail: { label: "Gmail", scopes: ["https://www.googleapis.com/auth/gmail.modify", "https://www.googleapis.com/auth/gmail.send"] },
  drive: { label: "Google Drive", scopes: ["https://www.googleapis.com/auth/drive.file", "https://www.googleapis.com/auth/drive.metadata.readonly", "https://www.googleapis.com/auth/drive.readonly"] },
  tasks: { label: "Google Tasks", scopes: ["https://www.googleapis.com/auth/tasks"] },
  sheets: { label: "Google Sheets", scopes: ["https://www.googleapis.com/auth/spreadsheets"] },
  docs: { label: "Google Docs", scopes: ["https://www.googleapis.com/auth/documents"] },
  contacts: { label: "Google Contacts", scopes: ["https://www.googleapis.com/auth/contacts.readonly"] },
} as const;

export type GoogleService = keyof typeof GOOGLE_SERVICES;

export function isGoogleService(value: string | null): value is GoogleService {
  return Boolean(value && Object.prototype.hasOwnProperty.call(GOOGLE_SERVICES, value));
}

export function googleOAuthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Google OAuth is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI.");
  }
  return { clientId, clientSecret, redirectUri };
}

function encryptionKey() {
  const encoded = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
  if (!encoded) throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY is not configured.");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  return key;
}

export function encryptGoogleTokens(value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export function decryptGoogleTokens<T>(value: string): T {
  const packed = Buffer.from(value, "base64");
  if (packed.length < 29) throw new Error("Stored Google token record is invalid.");
  const iv = packed.subarray(0, 12);
  const tag = packed.subarray(12, 28);
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8")) as T;
}
