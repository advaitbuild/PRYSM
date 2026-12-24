// Music (YouTube) model: tracks, imported playlists, link parsing, sanitizing.
// Pure and framework-free so it can be unit-tested.

export type MusicTrack = {
  videoId: string;
  title: string;
  channel: string;
  thumbnail?: string;
  durationSeconds?: number;
};

export type ImportedPlaylist = {
  id: string;
  name: string;
  sourcePlaylistId: string;
  tracks: MusicTrack[];
  importedAt?: string;
};


export type MusicState = {
  queue: MusicTrack[];
  favourites: MusicTrack[];
  playlists: ImportedPlaylist[];
  lastTrack: MusicTrack | null;
  /** Most-recently played first, capped at 50. */
  recentlyPlayed: MusicTrack[];
  volume: number; // 0-100
  focusWithMusic: boolean;
};

export const EMPTY_MUSIC_STATE: MusicState = {
  queue: [],
  favourites: [],
  playlists: [],
  lastTrack: null,
  recentlyPlayed: [],
  volume: 70,
  focusWithMusic: false,
};

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export const isVideoId = (value: unknown): value is string =>
  typeof value === "string" && VIDEO_ID.test(value);

// Always the 320x180 YouTube thumbnail: it is the largest size any PRYSM
// surface displays, and a fixed host lets next/image serve AVIF/WebP at the
// exact displayed size instead of shipping the full-size JPEG.
export const trackThumbnail = (track: MusicTrack): string =>
  `https://i.ytimg.com/vi/${track.videoId}/mqdefault.jpg`;

function sanitizeTrack(value: unknown): MusicTrack | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const track = value as Record<string, unknown>;
  if (!isVideoId(track.videoId)) return null;
  const title = typeof track.title === "string" && track.title.trim()
    ? track.title.trim().slice(0, 200)
    : "YouTube track";
  const channel = typeof track.channel === "string" ? track.channel.trim().slice(0, 120) : "";
  const thumbnail = typeof track.thumbnail === "string" && track.thumbnail.startsWith("https://")
    ? track.thumbnail.slice(0, 500)
    : undefined;
  const durationSeconds = typeof track.durationSeconds === "number" &&
    Number.isFinite(track.durationSeconds) && track.durationSeconds > 0 && track.durationSeconds <= 86400
    ? Math.round(track.durationSeconds)
    : undefined;
  return { videoId: track.videoId, title, channel, thumbnail, durationSeconds };
}

function sanitizeTrackList(value: unknown, max: number): MusicTrack[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const tracks: MusicTrack[] = [];
  for (const entry of value) {
    const track = sanitizeTrack(entry);
    if (!track || seen.has(track.videoId)) continue;
    seen.add(track.videoId);
    tracks.push(track);
    if (tracks.length >= max) break;
  }
  return tracks;
}

const PLAYLIST_ID = /^[A-Za-z0-9_-]{13,80}$/;

export const isPlaylistId = (value: unknown): value is string =>
  typeof value === "string" && PLAYLIST_ID.test(value);

function sanitizePlaylists(value: unknown): ImportedPlaylist[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const playlists: ImportedPlaylist[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const playlist = entry as Record<string, unknown>;
    if (!isPlaylistId(playlist.sourcePlaylistId) || seen.has(playlist.sourcePlaylistId)) continue;
    const tracks = sanitizeTrackList(playlist.tracks, 1000);
    if (!tracks.length) continue;
    seen.add(playlist.sourcePlaylistId);
    playlists.push({
      id: typeof playlist.id === "string" && playlist.id.trim()
        ? playlist.id.trim().slice(0, 100)
        : `yt-${playlist.sourcePlaylistId}`,
      name: typeof playlist.name === "string" && playlist.name.trim()
        ? playlist.name.trim().slice(0, 160)
        : "Imported playlist",
      sourcePlaylistId: playlist.sourcePlaylistId,
      tracks,
      importedAt: typeof playlist.importedAt === "string" ? playlist.importedAt.slice(0, 40) : undefined,
    });
    if (playlists.length >= 100) break;
  }
  return playlists;
}


/** Additive workspace field: old payloads (no `music`) load as empty state. */
export function sanitizeMusicState(value: unknown): MusicState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ...EMPTY_MUSIC_STATE };
  const state = value as Record<string, unknown>;
  const volume = typeof state.volume === "number" && Number.isFinite(state.volume)
    ? Math.min(100, Math.max(0, Math.round(state.volume)))
    : EMPTY_MUSIC_STATE.volume;
  return {
    queue: sanitizeTrackList(state.queue, 1000),
    favourites: sanitizeTrackList(state.favourites, 500),
    playlists: sanitizePlaylists(state.playlists),
    lastTrack: sanitizeTrack(state.lastTrack),
    recentlyPlayed: sanitizeTrackList(state.recentlyPlayed, 50),
    volume,
    focusWithMusic: state.focusWithMusic === true,
  };
}

// Search suggestions (pure helpers, unit-tested)

const CHANNEL_NOISE = /\b(vevo|official|music|records|entertainment|india|topic)\b/gi;

/** "T-Series" stays, "Arijit Singh - Topic" -> "Arijit Singh". */
export function cleanArtistName(channel: string): string {
  return channel
    .replace(/[-\u2013\u2014]\s*topic$/i, "")
    .replace(CHANNEL_NOISE, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const POPULAR_TERMS = [
  "arijit singh", "tum hi ho", "kesariya", "apna bana le", "pasoori",
  "punjabi songs", "bollywood romantic songs", "lofi hip hop radio",
  "old hindi songs", "english pop songs", "focus music",
];

/**
 * Instant local suggestions while typing: his own tracks/artists first,
 * then popular terms. The server suggest route adds YouTube's own list.
 */
export function localSearchSuggestions(query: string, music: MusicState, max = 8): string[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (value: string) => {
    const v = value.trim();
    const key = v.toLowerCase();
    if (!v || key === q || seen.has(key) || out.length >= max) return;
    seen.add(key);
    out.push(v);
  };
  const pools = [
    ...music.recentlyPlayed,
    ...music.favourites,
    ...music.queue,
    ...music.playlists.flatMap((p) => p.tracks.slice(0, 10)),
  ];
  for (const track of pools) {
    const title = track.title.split(/[|(\-–—]/)[0].trim();
    if (title.toLowerCase().includes(q)) push(title);
    const artist = cleanArtistName(track.channel ?? "");
    if (artist && artist.toLowerCase().includes(q)) push(`${artist} songs`);
    if (out.length >= max) break;
  }
  for (const term of POPULAR_TERMS) {
    if (term.includes(q) || q.split(" ").some((word) => word.length > 2 && term.includes(word))) push(term);
  }
  return out;
}

/** Merge local + YouTube suggestions, deduped, capped. */
export function mergeSuggestions(local: string[], remote: string[], max = 8): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of [...local, ...remote]) {
    const v = value.trim();
    const key = v.toLowerCase();
    if (!v || seen.has(key)) continue;
    seen.add(key);
    out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

/** Extract a video id from a pasted YouTube link (watch/shorts/embed/youtu.be/music). */
export function parseYouTubeLink(input: string): string | null {
  const raw = input.trim();
  if (isVideoId(raw)) return raw;
  const text: string = raw;
  let url: URL;
  try {
    url = new URL(text.startsWith("http") ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0];
    return isVideoId(id) ? id : null;
  }
  if (host !== "youtube.com" && host !== "music.youtube.com" && host !== "youtube-nocookie.com") return null;
  const v: string | null = url.searchParams.get("v");
  if (v && isVideoId(v)) return v;
  const parts = url.pathname.split("/").filter(Boolean);
  if (["shorts", "embed", "live", "v"].includes(parts[0]) && isVideoId(parts[1])) return parts[1];
  return null;
}

/**
 * Extract a playlist id from a pasted YouTube playlist link or a raw id.
 * Handles playlist?list=, watch?v=…&list=, music.youtube.com and youtu.be links.
 * A bare 11-char video id is not a playlist and returns null.
 */
export function parseYouTubePlaylistLink(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  if (isPlaylistId(raw) && !raw.includes(".")) return raw;
  let url: URL;
  try {
    url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, "");
  if (host !== "youtube.com" && host !== "music.youtube.com" &&
      host !== "youtube-nocookie.com" && host !== "youtu.be") return null;
  const list = url.searchParams.get("list");
  return isPlaylistId(list) ? list : null;
}

export const formatTrackTime = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
};

