import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// YouTube search proxy. The API key stays server-side (YOUTUBE_API_KEY env
// var, set in Vercel → Project → Settings → Environment Variables). Without
// it we return 501 { configured: false } and the Music page falls back to
// curated playlists + paste-a-link.

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

type SearchItem = {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: Record<string, { url?: string } | undefined>;
  };
};

type VideoItem = {
  id?: string;
  contentDetails?: { duration?: string };
  status?: { embeddable?: boolean };
};

/** ISO-8601 duration (PT1H2M3S) → seconds. */
function parseDuration(iso: string | undefined): number | undefined {
  if (!iso) return undefined;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return undefined;
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
  return seconds > 0 ? seconds : undefined;
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
  }

  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 120);
  if (!query) {
    return NextResponse.json({ error: "Missing search query." }, { status: 400, headers: NO_STORE });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { configured: false, error: "YouTube search is not configured yet." },
      { status: 501, headers: NO_STORE },
    );
  }

  try {
    const searchParams = new URLSearchParams({
      part: "snippet",
      type: "video",
      videoCategoryId: "10", // Music
      maxResults: "15",
      q: query,
      key: apiKey,
    });
    const searchResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${searchParams}`,
      { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10000) },
    );
    if (!searchResponse.ok) {
      return NextResponse.json(
        { configured: true, error: "YouTube search failed. Please try again." },
        { status: 502, headers: NO_STORE },
      );
    }
    const searchPayload = (await searchResponse.json()) as { items?: SearchItem[] };
    const items = (searchPayload.items ?? []).filter((item) => item.id?.videoId);
    const ids = items.map((item) => item.id!.videoId!);

    // Durations + embeddable flag (skip videos that cannot play in PRYSM).
    const details = new Map<string, { durationSeconds?: number; embeddable: boolean }>();
    if (ids.length) {
      const detailParams = new URLSearchParams({
        part: "contentDetails,status",
        id: ids.join(","),
        key: apiKey,
      });
      const detailResponse = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?${detailParams}`,
        { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10000) },
      );
      if (detailResponse.ok) {
        const detailPayload = (await detailResponse.json()) as { items?: VideoItem[] };
        for (const video of detailPayload.items ?? []) {
          if (video.id) {
            details.set(video.id, {
              durationSeconds: parseDuration(video.contentDetails?.duration),
              embeddable: video.status?.embeddable !== false,
            });
          }
        }
      }
    }

    const results = items
      .filter((item) => details.get(item.id!.videoId!)?.embeddable !== false)
      .map((item) => {
        const videoId = item.id!.videoId!;
        const thumbs = item.snippet?.thumbnails ?? {};
        return {
          videoId,
          title: item.snippet?.title ?? "YouTube track",
          channel: item.snippet?.channelTitle ?? "",
          thumbnail: thumbs.medium?.url ?? thumbs.default?.url ?? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          durationSeconds: details.get(videoId)?.durationSeconds,
        };
      });

    return NextResponse.json({ configured: true, results }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { configured: true, error: "YouTube search is unavailable right now." },
      { status: 502, headers: NO_STORE },
    );
  }
}
