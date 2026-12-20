// Music (YouTube) model: tracks, curated playlists, link parsing, sanitizing.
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
  volume: number; // 0-100
  focusWithMusic: boolean;
};

export const EMPTY_MUSIC_STATE: MusicState = {
  queue: [],
  favourites: [],
  playlists: [],
  lastTrack: null,
  volume: 70,
  focusWithMusic: false,
};

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export const isVideoId = (value: unknown): value is string =>
  typeof value === "string" && VIDEO_ID.test(value);

export const trackThumbnail = (track: MusicTrack): string =>
  track.thumbnail && track.thumbnail.startsWith("https://")
    ? track.thumbnail
    : `https://i.ytimg.com/vi/${track.videoId}/hqdefault.jpg`;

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
    const tracks = sanitizeTrackList(playlist.tracks, 200);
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
    if (playlists.length >= 50) break;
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
    queue: sanitizeTrackList(state.queue, 200),
    favourites: sanitizeTrackList(state.favourites, 500),
    playlists: sanitizePlaylists(state.playlists),
    lastTrack: sanitizeTrack(state.lastTrack),
    volume,
    focusWithMusic: state.focusWithMusic === true,
  };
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

export type CuratedPlaylist = {
  id: string;
  name: string;
  note: string;
  tracks: MusicTrack[];
};

// Real public YouTube videos (verified via oEmbed). No API key needed for these.
export const CURATED_PLAYLISTS: CuratedPlaylist[] = [
  {
    id: "lofi",
    name: "Lo-fi",
    note: "Beats to relax / study to",
    tracks: [
      { videoId: "jfKfPfyJRdk", title: "lofi hip hop radio — beats to relax/study to", channel: "Lofi Girl" },
      { videoId: "DWcJFNfaw9c", title: "lofi hip hop radio — beats to sleep/chill to", channel: "Lofi Girl" },
      { videoId: "lTRiuFIWV54", title: "1 A.M Study Session [lofi hip hop]", channel: "Lofi Girl" },
      { videoId: "n61ULEU7CO0", title: "Best of lofi hip hop 2021", channel: "Lofi Girl" },
    ],
  },
  {
    id: "bollywood",
    name: "Bollywood",
    note: "Arijit & favourites",
    tracks: [
      { videoId: "Umqb9KENgmk", title: "Tum Hi Ho — Aashiqui 2", channel: "T-Series" },
      { videoId: "BddP6PYo2gs", title: "Kesariya — Brahmāstra", channel: "Sony Music India" },
      { videoId: "ElZfdU54Cp8", title: "Apna Bana Le — Bhediya", channel: "Zee Music Company" },
      { videoId: "VAdGW7QDJiU", title: "Chaleya — Jawan", channel: "T-Series" },
    ],
  },
  {
    id: "focus",
    name: "Focus",
    note: "Deep work, no lyrics",
    tracks: [
      { videoId: "7NOSDKb0HlU", title: "lofi hip hop radio — beats to study/relax to", channel: "Chillhop Music" },
      { videoId: "4Tr0otuiQuU", title: "Beethoven — Moonlight Sonata (full)", channel: "andrea romano" },
      { videoId: "jfKfPfyJRdk", title: "lofi hip hop radio — beats to relax/study to", channel: "Lofi Girl" },
    ],
  },
  {
    id: "punjabi",
    name: "Punjabi",
    note: "AP Dhillon & Coke Studio",
    tracks: [
      { videoId: "vX2cDW8LUWk", title: "Excuses — AP Dhillon", channel: "Intense" },
      { videoId: "5Eqb_-j3FDA", title: "Pasoori — Ali Sethi x Shae Gill", channel: "Coke Studio Pakistan" },
    ],
  },
];

export const curatedPlaylistById = (id: string): CuratedPlaylist | undefined =>
  CURATED_PLAYLISTS.find((playlist) => playlist.id === id);
