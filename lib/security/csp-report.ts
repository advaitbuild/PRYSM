export type SafeCspReport = {
  directive: string;
  blocked: string;
  source: string;
  disposition: string;
};

function safeOrigin(value: string): string {
  if (value === "unknown" || value === "inline" || value === "eval") return value;
  try {
    const url = new URL(value);
    return url.origin === "null" ? url.protocol : url.origin;
  } catch {
    return value.slice(0, 80);
  }
}

export function sanitizeCspReport(value: unknown): SafeCspReport | null {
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

export function normalizeCspReports(payload: unknown): SafeCspReport[] {
  const entries = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object" && "csp-report" in payload
      ? [(payload as Record<string, unknown>)["csp-report"]]
      : [payload];

  return entries
    .slice(0, 10)
    .map(sanitizeCspReport)
    .filter((report): report is SafeCspReport => report !== null);
}
