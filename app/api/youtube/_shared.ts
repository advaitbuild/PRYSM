import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { requireConfirmedUser, rateLimited as guardRateLimited } from "@/lib/security/api-guard";
import { withCircuitBreaker, CircuitOpenError } from "@/lib/circuit-breaker";

// Shared helpers for the YouTube search + playlist-import routes.
// The API key stays server-side (YOUTUBE_API_KEY env var, set in
// Vercel → Project → Settings → Environment Variables). Without it the
// routes return 501 { configured: false } and the Music page falls back
// to queue/favourites/imported playlists.

export const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export async function requireUser() { return requireConfirmedUser(); }

export const rateLimited = guardRateLimited;

export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
}

export function notConfigured(what: string) {
  return NextResponse.json(
    { configured: false, error: `YouTube ${what} is not configured yet.` },
    { status: 501, headers: NO_STORE },
  );
}

/** ISO-8601 duration (PT1H2M3S) → seconds. */
export function parseDuration(iso: string | undefined): number | undefined {
  if (!iso) return undefined;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return undefined;
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
  return seconds > 0 ? seconds : undefined;
}

export async function youtubeFetch<T>(path: string, params: Record<string, string>, apiKey: string) {
  const searchParams = new URLSearchParams({ ...params, key: apiKey });
  let response: Response;
  try {
    response = await withCircuitBreaker("youtube", "YouTube", () =>
      fetch(`https://www.googleapis.com/youtube/v3/${path}?${searchParams}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }), { isFailure: (r: Response) => r.status >= 500 });
  } catch (error) {
    if (error instanceof CircuitOpenError) return { ok: false as const, status: 503, payload: null };
    throw error;
  }
  if (!response.ok) return { ok: false as const, status: response.status, payload: null };
  return { ok: true as const, status: response.status, payload: (await response.json()) as T };
}

type VideoItem = {
  id?: string;
  contentDetails?: { duration?: string };
  status?: { embeddable?: boolean; privacyStatus?: string };
};

type VideoDetail = { durationSeconds?: number; embeddable: boolean };

// Public, rarely-changing data (duration/embeddable for a video id), so
// it is safe in the shared Next.js server cache — no user data, and the
// API key is read inside so it never becomes part of a cache key.
// 6h expiry: embeddable/privacy can change, and re-import picks it up then.
const cachedVideoBatch = unstable_cache(
  async (sortedIds: string[]): Promise<Array<[string, VideoDetail]>> => {
    const apiKey = process.env.YOUTUBE_API_KEY ?? "";
    const result = await youtubeFetch<{ items?: VideoItem[] }>(
      "videos",
      { part: "contentDetails,status", id: sortedIds.join(",") },
      apiKey,
    );
    // Throw so failures are never cached as "no details".
    if (!result.ok) throw new Error(`youtube videos ${result.status}`);
    const entries: Array<[string, VideoDetail]> = [];
    for (const video of result.payload.items ?? []) {
      if (video.id) {
        entries.push([video.id, {
          durationSeconds: parseDuration(video.contentDetails?.duration),
          embeddable: video.status?.embeddable !== false && video.status?.privacyStatus !== "private",
        }]);
      }
    }
    return entries;
  },
  ["youtube-video-details"],
  { revalidate: 6 * 60 * 60, tags: ["youtube-video-details"] },
);

/** Durations + embeddable flags for up to 200 video ids (batched by 50). */
export async function videoDetails(ids: string[], apiKey: string) {
  void apiKey; // key is read inside the cached fetcher (see above)
  const details = new Map<string, VideoDetail>();
  const unique = [...new Set(ids)];
  const batches: string[][] = [];
  for (let i = 0; i < unique.length; i += 50) batches.push(unique.slice(i, i + 50).sort());
  // Each batch is already one id IN (...) call; run the batches in parallel
  // instead of sequentially (a 1,000-track import was 20 serial calls).
  const results = await Promise.all(batches.map(batch =>
    cachedVideoBatch(batch).catch(() => [] as Array<[string, VideoDetail]>)));
  for (const entries of results) {
    for (const [id, detail] of entries) details.set(id, detail);
  }
  return details;
}
