import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Shared helpers for the YouTube search + playlist-import routes.
// The API key stays server-side (YOUTUBE_API_KEY env var, set in
// Vercel → Project → Settings → Environment Variables). Without it the
// routes return 501 { configured: false } and the Music page falls back
// to queue/favourites/imported playlists.

export const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export async function requireUser() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  return error || !user ? null : user;
}

/**
 * Per-user sliding-window rate limit (in memory, per server instance).
 * Best effort on serverless: it stops a single signed-in user from burning
 * the shared YOUTUBE_API_KEY quota in a loop, which is the realistic abuse.
 */
const RATE_BUCKETS = new Map<string, number[]>();

export function rateLimited(userId: string, bucket: string, limit: number, windowMs = 60_000) {
  const key = bucket + ":" + userId;
  const now = Date.now();
  const hits = (RATE_BUCKETS.get(key) ?? []).filter((at) => now - at < windowMs);
  if (hits.length >= limit) {
    RATE_BUCKETS.set(key, hits);
    const retryAfter = Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000));
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(retryAfter) } },
    );
  }
  hits.push(now);
  RATE_BUCKETS.set(key, hits);
  if (RATE_BUCKETS.size > 5000) {
    for (const [k, v] of RATE_BUCKETS) if (!v.some((at) => now - at < windowMs)) RATE_BUCKETS.delete(k);
  }
  return null;
}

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
  const response = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${searchParams}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return { ok: false as const, status: response.status, payload: null };
  return { ok: true as const, status: response.status, payload: (await response.json()) as T };
}

type VideoItem = {
  id?: string;
  contentDetails?: { duration?: string };
  status?: { embeddable?: boolean; privacyStatus?: string };
};

/** Durations + embeddable flags for up to 200 video ids (batched by 50). */
export async function videoDetails(ids: string[], apiKey: string) {
  const details = new Map<string, { durationSeconds?: number; embeddable: boolean }>();
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const result = await youtubeFetch<{ items?: VideoItem[] }>(
      "videos",
      { part: "contentDetails,status", id: batch.join(",") },
      apiKey,
    );
    if (!result.ok) continue;
    for (const video of result.payload.items ?? []) {
      if (video.id) {
        details.set(video.id, {
          durationSeconds: parseDuration(video.contentDetails?.duration),
          embeddable: video.status?.embeddable !== false && video.status?.privacyStatus !== "private",
        });
      }
    }
  }
  return details;
}
