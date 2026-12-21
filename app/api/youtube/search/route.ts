import { NextRequest, NextResponse } from "next/server";
import { NO_STORE, notConfigured, rateLimited, requireUser, unauthorized, videoDetails, youtubeFetch } from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// YouTube search proxy. The API key stays server-side (YOUTUBE_API_KEY env
// var, set in Vercel → Project → Settings → Environment Variables). Without
// it we return 501 { configured: false } and the Music page falls back to
// queue/favourites/imported playlists.

type SearchItem = {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: Record<string, { url?: string } | undefined>;
  };
};

export async function GET(request: NextRequest) {
  const user = await requireUser();
  if (!user) return unauthorized();
  const limited = rateLimited(user.id, "search", 20);
  if (limited) return limited;

  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 120);
  if (!query) {
    return NextResponse.json({ error: "Missing search query." }, { status: 400, headers: NO_STORE });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return notConfigured("search");

  try {
    const search = await youtubeFetch<{ items?: SearchItem[] }>("search", {
      part: "snippet",
      type: "video",
      videoCategoryId: "10", // Music
      maxResults: "15",
      q: query,
    }, apiKey);
    if (!search.ok) {
      return NextResponse.json(
        { configured: true, error: "YouTube search failed. Please try again." },
        { status: 502, headers: NO_STORE },
      );
    }
    const items = (search.payload.items ?? []).filter((item) => item.id?.videoId);
    const ids = items.map((item) => item.id!.videoId!);

    // Durations + embeddable flag (skip videos that cannot play in PRYSM).
    const details = await videoDetails(ids, apiKey);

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
