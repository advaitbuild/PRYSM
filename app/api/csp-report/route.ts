import { NextResponse } from "next/server";
import { normalizeCspReports } from "@/lib/security/csp-report";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 16 * 1024;
const HITS = new Map<string, number[]>();
function rateLimited(request: Request): boolean {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const hits = (HITS.get(ip) ?? []).filter((at) => now - at < 60_000);
  if (hits.length >= 60) { HITS.set(ip, hits); return true; }
  hits.push(now); HITS.set(ip, hits);
  if (HITS.size > 5000) for (const [k, v] of HITS) if (!v.some((at) => now - at < 60_000)) HITS.delete(k);
  return false;
}

export async function POST(request: Request) {
  if (rateLimited(request)) return new NextResponse(null, { status: 429 });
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
    const reports = normalizeCspReports(payload);

    if (reports.length) {
      console.warn("CSP_VIOLATION_REPORT", JSON.stringify(reports));
    }

    return new NextResponse(null, { status: 204 });
  } catch {
    return new NextResponse(null, { status: 400 });
  }
}
