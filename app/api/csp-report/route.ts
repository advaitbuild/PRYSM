import { NextResponse } from "next/server";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_REPORTS = 10;

function safeReport(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  const body =
    item.body && typeof item.body === "object"
      ? (item.body as Record<string, unknown>)
      : item;

  const directive =
    typeof body.effectiveDirective === "string"
      ? body.effectiveDirective
      : typeof body.violatedDirective === "string"
        ? body.violatedDirective
        : typeof body["violated-directive"] === "string"
          ? body["violated-directive"]
          : "unknown";
  const blocked =
    typeof body.blockedURL === "string"
      ? body.blockedURL
      : typeof body["blocked-uri"] === "string"
        ? body["blocked-uri"]
        : "unknown";
  const source =
    typeof body.sourceFile === "string"
      ? body.sourceFile
      : typeof body["source-file"] === "string"
        ? body["source-file"]
        : "unknown";

  // Keep logs useful without recording full URLs, query strings, or raw reports.
  const safeOrigin = (value: string) => {
    if (value === "unknown" || value === "inline" || value === "eval") return value;
    try {
      const url = new URL(value);
      return url.origin;
    } catch {
      return value.slice(0, 80);
    }
  };

  return {
    directive: directive.slice(0, 100),
    blocked: safeOrigin(blocked),
    source: safeOrigin(source),
    disposition:
      typeof body.disposition === "string"
        ? body.disposition.slice(0, 30)
        : "unknown",
  };
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_BODY_BYTES) {
    return new NextResponse(null, { status: 413 });
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    return new NextResponse(null, { status: 413 });
  }

  try {
    const payload: unknown = JSON.parse(raw);
    const entries = Array.isArray(payload)
      ? payload
      : payload && typeof payload === "object" && "csp-report" in payload
        ? [(payload as Record<string, unknown>)["csp-report"]]
        : [payload];

    const reports = entries
      .slice(0, MAX_REPORTS)
      .map(safeReport)
      .filter((report): report is NonNullable<typeof report> => report !== null);

    if (reports.length) {
      console.warn("CSP_VIOLATION_REPORT", JSON.stringify(reports));
    }

    return new NextResponse(null, { status: 204 });
  } catch {
    return new NextResponse(null, { status: 400 });
  }
}
