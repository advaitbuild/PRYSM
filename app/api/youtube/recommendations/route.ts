import { NextRequest, NextResponse } from "next/server";
import { NO_STORE, notConfigured, requireUser, unauthorized, videoDetails, youtubeFetch } from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Music recommendations: seed searches (his favourite/recent artists, a mood,
// or popular starters) merged into one deduped batch. Search.list costs
// ~100 quota units per seed, so results are cached in-memory for 6 hours
// per seed set (the client also caches in the workspace payload). The
// "Aur dikhao" refresh passes refresh=1 to rotate the batch.

type SearchItem = {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: Record<string, { url?: string } | undefined>;
  };
};

type Track = {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string;
  durationSeconds?: number;
};

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; tracks: Track[] }>();

function rotate<T>(items: T[], offset: number): T[] {
  if (!items.length) return items;
  const at = ((offset % items.length) + items.length) % items.length;
  return [...items.slice(at), ...items.slice(0, at)];
}

export async function GET(request: NextRequest) {
  if (!(await requireUser())) return unauthorized();

  const params = request.nextUrl.searchParams;
  const seeds = (params.get("seeds") ?? "")
    .split("|")
    .map((seed) => seed.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 3);
  const refresh = params.get("refresh") === "1";
  if (!seeds.length) {
    return NextResponse.json({ error: "Missing recommendation seeds." }, { status: 400, headers: NO_STORE });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return notConfigured("recommendations");

  const cacheKey = seeds.join("|").toLowerCase();
  const hit = cache.get(cacheKey);
  if (hit && !refresh && Date.now() - hit.at < CACHE_TTL_MS) {
    return NextResponse.json(
      { configured: true, cached: true, results: hit.tracks },
      { headers: { ...NO_STORE, "X-PRYSM-Cache": "hit" } },
    );
  }

  try {
    const perSeed: Track[][] = [];
    let quotaHit = false;
    for (const seed of seeds) {
      const search = await youtubeFetch<{ items?: SearchItem[] }>("search", {
        part: "snippet",
        type: "video",
        videoCategoryId: "10", // Music
        maxResults: "12",
        q: seed,
      }, apiKey);
      if (!search.ok) {
        if (search.status === 403) quotaHit = true;
        continue;
      }
      const items = (search.payload.items ?? []).filter((item) => item.id?.videoId);
      perSeed.push(items.map((item) => {
        const videoId = item.id!.videoId!;
        const thumbs = item.snippet?.thumbnails ?? {};
        return {
          videoId,
          title: item.snippet?.title ?? "YouTube track",
          channel: item.snippet?.channelTitle ?? "",
          thumbnail: thumbs.medium?.url ?? thumbs.default?.url ??
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        };
      }));
    }

    if (!perSeed.flat().length) {
      return NextResponse.json(
        { configured: true, error: quotaHit ? "quota" : "recommendations-failed" },
        { status: 502, headers: NO_STORE },
      );
    }

    // Interleave seeds so no single artist dominates the top of the list.
    const merged: Track[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < 12; i += 1) {
      for (const list of perSeed) {
        const track = list[i];
        if (track && !seen.has(track.videoId)) {
          seen.add(track.videoId);
          merged.push(track);
        }
      }
    }

    const details = await videoDetails(merged.map((t) => t.videoId), apiKey);
    const playable = merged
      .filter((t) => details.get(t.videoId)?.embeddable !== false)
      .map((t) => ({ ...t, durationSeconds: details.get(t.videoId)?.durationSeconds }))
      .slice(0, 24);

    // Rotate daily (and on refresh) so the batch feels fresh without quota.
    const dayOffset = Math.floor(Date.now() / 86400000) + (refresh ? Math.floor(Math.random() * 8) + 1 : 0);
    const results = rotate(playable, dayOffset);

    cache.set(cacheKey, { at: Date.now(), tracks: results });
    if (cache.size > 50) cache.delete(cache.keys().next().value as string);

    return NextResponse.json(
      { configured: true, cached: false, results },
      { headers: { ...NO_STORE, "X-PRYSM-Cache": "miss" } },
    );
  } catch {
    return NextResponse.json(
      { configured: true, error: "recommendations-failed" },
      { status: 502, headers: NO_STORE },
    );
  }
}
