import { NextRequest, NextResponse } from "next/server";
import { NO_STORE, rateLimited, requireUser, unauthorized } from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Search-as-you-type suggestions from YouTube's own suggest service
// (no API key, no quota). The client merges these with local suggestions
// from his favourites/history, so the dropdown works even if this fails.

const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; suggestions: string[] }>();

export async function GET(request: NextRequest) {
  const user = await requireUser();
  if (!user) return unauthorized();
  const limited = rateLimited(user.id, "suggest", 60);
  if (limited) return limited;

  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (query.length < 2) {
    return NextResponse.json({ suggestions: [] }, { headers: NO_STORE });
  }

  const key = query.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return NextResponse.json({ suggestions: hit.suggestions }, { headers: NO_STORE });
  }

  try {
    const url = "https://suggestqueries.google.com/complete/search" +
      `?client=firefox&ds=yt&q=${encodeURIComponent(query)}`;
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw new Error(`suggest ${response.status}`);
    const payload = (await response.json()) as unknown;
    const raw = Array.isArray(payload) && Array.isArray(payload[1]) ? payload[1] : [];
    const suggestions = raw
      .filter((value): value is string => typeof value === "string")
      .map((value) => value.trim().slice(0, 100))
      .filter(Boolean)
      .slice(0, 8);
    cache.set(key, { at: Date.now(), suggestions });
    if (cache.size > 200) cache.delete(cache.keys().next().value as string);
    return NextResponse.json({ suggestions }, { headers: NO_STORE });
  } catch {
    // Suggestions are an enhancement; local ones still show client-side.
    return NextResponse.json({ suggestions: [] }, { headers: NO_STORE });
  }
}
