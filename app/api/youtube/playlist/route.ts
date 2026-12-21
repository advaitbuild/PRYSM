import { NextRequest, NextResponse } from "next/server";
import { parseYouTubePlaylistLink } from "@/lib/music";
import { NO_STORE, notConfigured, rateLimited, requireUser, unauthorized, videoDetails, youtubeFetch } from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// YouTube playlist import proxy. Same server-side YOUTUBE_API_KEY as search;
// without it we return 501 { configured: false } and the Music page explains
// that import/search need the free key (single-video link paste still works).

const MAX_TRACKS = 1000;

type PlaylistMetaItem = {
  snippet?: { title?: string };
  contentDetails?: { itemCount?: number };
};

type PlaylistItem = {
  snippet?: {
    title?: string;
    videoOwnerChannelTitle?: string;
    channelTitle?: string;
    thumbnails?: Record<string, { url?: string } | undefined>;
    resourceId?: { videoId?: string };
  };
  contentDetails?: { videoId?: string };
  status?: { privacyStatus?: string };
};

export async function GET(request: NextRequest) {
  const user = await requireUser();
  if (!user) return unauthorized();
  const limited = rateLimited(user.id, "playlist", 6);
  if (limited) return limited;

  const raw = (request.nextUrl.searchParams.get("list") ?? "").trim().slice(0, 500);
  const playlistId = parseYouTubePlaylistLink(raw);
  if (!playlistId) {
    return NextResponse.json(
      { configured: true, error: "invalid-playlist" },
      { status: 400, headers: NO_STORE },
    );
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return notConfigured("playlist import");

  try {
    // Playlist title first — a private/deleted playlist returns no items here.
    const meta = await youtubeFetch<{ items?: PlaylistMetaItem[] }>("playlists", {
      part: "snippet,contentDetails",
      id: playlistId,
    }, apiKey);
    if (!meta.ok) {
      return NextResponse.json(
        { configured: true, error: meta.status === 403 ? "quota" : "import-failed" },
        { status: 502, headers: NO_STORE },
      );
    }
    const metaItem = meta.payload.items?.[0];
    if (!metaItem) {
      return NextResponse.json(
        { configured: true, error: "playlist-not-found" },
        { status: 404, headers: NO_STORE },
      );
    }
    const name = metaItem.snippet?.title?.trim() || "Imported playlist";

    // Page through playlistItems (50/page) up to MAX_TRACKS usable tracks.
    const candidates: Array<{ videoId: string; title: string; channel: string; thumbnail?: string }> = [];
    let pageToken: string | undefined;
    let skipped = 0;
    while (candidates.length < MAX_TRACKS) {
      const page = await youtubeFetch<{ items?: PlaylistItem[]; nextPageToken?: string }>(
        "playlistItems",
        {
          part: "snippet,contentDetails,status",
          playlistId,
          maxResults: "50",
          ...(pageToken ? { pageToken } : {}),
        },
        apiKey,
      );
      if (!page.ok) {
        return NextResponse.json(
          { configured: true, error: page.status === 403 ? "quota" : page.status === 404 ? "playlist-not-found" : "import-failed" },
          { status: page.status === 404 ? 404 : 502, headers: NO_STORE },
        );
      }
      for (const item of page.payload.items ?? []) {
        const videoId = item.contentDetails?.videoId ?? item.snippet?.resourceId?.videoId;
        const title = item.snippet?.title?.trim();
        if (!videoId || !title || title === "Deleted video" || title === "Private video" ||
            item.status?.privacyStatus === "private") {
          skipped += 1;
          continue;
        }
        const thumbs = item.snippet?.thumbnails ?? {};
        candidates.push({
          videoId,
          title,
          channel: item.snippet?.videoOwnerChannelTitle ?? item.snippet?.channelTitle ?? "",
          thumbnail: thumbs.medium?.url ?? thumbs.default?.url ??
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        });
        if (candidates.length >= MAX_TRACKS) break;
      }
      pageToken = page.payload.nextPageToken;
      if (!pageToken) break;
    }

    if (!candidates.length) {
      return NextResponse.json(
        { configured: true, error: "playlist-empty" },
        { status: 404, headers: NO_STORE },
      );
    }

    // Drop non-embeddable/private videos and attach durations.
    const details = await videoDetails(candidates.map((track) => track.videoId), apiKey);
    const tracks = candidates
      .filter((track) => {
        const detail = details.get(track.videoId);
        if (detail && !detail.embeddable) { skipped += 1; return false; }
        return true;
      })
      .map((track) => ({ ...track, durationSeconds: details.get(track.videoId)?.durationSeconds }));

    if (!tracks.length) {
      return NextResponse.json(
        { configured: true, error: "playlist-empty" },
        { status: 404, headers: NO_STORE },
      );
    }

    return NextResponse.json(
      {
        configured: true,
        playlist: { name, sourcePlaylistId: playlistId, tracks },
        skipped,
        totalCount: metaItem.contentDetails?.itemCount ?? tracks.length + skipped,
        importedCount: tracks.length,
        truncated: (metaItem.contentDetails?.itemCount ?? tracks.length) > tracks.length + skipped,
      },
      { headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { configured: true, error: "import-failed" },
      { status: 502, headers: NO_STORE },
    );
  }
}
