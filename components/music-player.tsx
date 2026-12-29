"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Heart, ListMusic, Music2, Pause, Play, Plus, Search, SkipBack, SkipForward,
  Trash2, Volume2, X, ChevronUp, Download, ListPlus,
} from "lucide-react";
import {
  formatTrackTime, localSearchSuggestions, mergeSuggestions,
  parseYouTubePlaylistLink, trackThumbnail,
  type ImportedPlaylist, type MusicState, type MusicTrack,
} from "@/lib/music";
import Image from "next/image";
import { EmptyState, SwipeRow } from "@/components/premium-interactions";

export type MusicCommand =
  | { nonce: number; kind: "search"; query: string }
  | { nonce: number; kind: "stop" }
  | { nonce: number; kind: "import"; input: string }
  | { nonce: number; kind: "open" };

type YTPlayer = {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  loadVideoById: (videoId: string) => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
};

declare global {
  interface Window {
    YT?: {
      Player: new (element: HTMLElement, options: Record<string, unknown>) => YTPlayer;
      PlayerState: { ENDED: number; PLAYING: number; PAUSED: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    const timer = window.setTimeout(() => {
      ytApiPromise = null;
      reject(new Error("youtube-api-timeout"));
    }, 12000);
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer);
      previous?.();
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timer);
      ytApiPromise = null;
      reject(new Error("youtube-api-blocked"));
    };
    document.head.appendChild(script);
  });
  return ytApiPromise;
}

export function MusicPlayer({
  music, setMusic, view, go, notify, command, focusRunning, onCurrentChange,
}: {
  music: MusicState;
  setMusic: (updater: (previous: MusicState) => MusicState) => void;
  view: string;
  go: (view: string) => void;
  notify: (message: string, undo?: () => void) => void;
  command: MusicCommand | null;
  focusRunning: boolean;
  onCurrentChange?: (active: boolean) => void;
}) {
  const [current, setCurrent] = useState<MusicTrack | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [videoExpanded, setVideoExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [results, setResults] = useState<MusicTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchConfigured, setSearchConfigured] = useState<boolean | null>(null);
  const [importInput, setImportInput] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importConfigured, setImportConfigured] = useState<boolean | null>(null);
  const [pendingImport, setPendingImport] = useState<
    (Omit<ImportedPlaylist, "id"> & { skipped: number; truncated: boolean }) | null
  >(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestIndex, setSuggestIndex] = useState(-1);
  const musicRef = useRef(music);
  musicRef.current = music;

  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const playerReadyRef = useRef(false);
  const pendingTrackRef = useRef<MusicTrack | null>(null);
  const wantPlayingRef = useRef(false);
  const currentRef = useRef<MusicTrack | null>(null);
  const queueRef = useRef<MusicTrack[]>(music.queue);
  const errorSkipsRef = useRef(0);
  const handledCommandRef = useRef(0);
  const previousFocusRef = useRef(focusRunning);
  queueRef.current = music.queue;
  currentRef.current = current;

  const persistPlayback = useCallback((track: MusicTrack, queue: MusicTrack[]) => {
    setMusic((previous) => ({
      ...previous,
      queue,
      lastTrack: track,
      recentlyPlayed: [track, ...previous.recentlyPlayed.filter((t) => t.videoId !== track.videoId)].slice(0, 100),
    }));
  }, [setMusic]);

  const playTrack = useCallback(async (track: MusicTrack, queue?: MusicTrack[]) => {
    const nextQueue = queue ?? queueRef.current;
    wantPlayingRef.current = true;
    pendingTrackRef.current = track;
    setCurrent(track);
    setProgress(0);
    setDuration(track.durationSeconds ?? 0);
    persistPlayback(track, nextQueue.some((t) => t.videoId === track.videoId) ? nextQueue : [track, ...nextQueue]);
    try {
      await loadYouTubeApi();
    } catch {
      setPlaying(false);
      notify("Music could not load. Check your connection, then tap play again.");
      return;
    }
    if (!window.YT?.Player || !hostRef.current) {
      setPlaying(false);
      notify("Music player is not ready yet. Tap play again in a moment.");
      return;
    }
    if (playerRef.current) {
      // Player exists but may still be initialising: onReady plays the
      // pending track, so never call into a half-built player.
      if (playerReadyRef.current) {
        playerRef.current.loadVideoById(track.videoId);
        playerRef.current.playVideo();
      }
      return;
    }
    playerRef.current = new window.YT.Player(hostRef.current, {
      // Use the standard YouTube player host. Some managed networks allow
      // youtube.com embeds but block the privacy-enhanced youtube-nocookie.com
      // host; ListenFree playback on the same network makes this worth testing.
      host: "https://www.youtube.com",
      videoId: track.videoId,
      playerVars: { autoplay: 1, rel: 0, modestbranding: 1, playsinline: 1, origin: window.location.origin },
      events: {
        onReady: (event: { target: YTPlayer }) => {
          playerReadyRef.current = true;
          event.target.setVolume(musicRef.current.volume);
          const pending = pendingTrackRef.current;
          if (pending && pending.videoId !== track.videoId) {
            event.target.loadVideoById(pending.videoId);
          }
          if (wantPlayingRef.current) event.target.playVideo();
        },
        onStateChange: (event: { data: number }) => {
          const states = window.YT?.PlayerState;
          if (!states) return;
          if (event.data === states.PLAYING) { setPlaying(true); errorSkipsRef.current = 0; }
          if (event.data === states.PAUSED) setPlaying(false);
          // CUED (5) / UNSTARTED (-1): autoplay was blocked (common on
          // iPhone when the tap gesture chain was broken). Keep the mini
          // player showing Play so one direct tap starts it.
          if (event.data === 5 || event.data === -1) setPlaying(false);
          if (event.data === states.ENDED) void playNextRef.current();
        },
        onError: (event: { data: number }) => {
          // Preserve the actual IFrame API error so network/embedding failures
          // can be distinguished instead of reporting every failure as disabled embedding.
          const errorCode = event.data;
          const errorMessage: Record<number, string> = {
            2: "Invalid video request",
            5: "HTML5 player error",
            100: "Video unavailable or removed",
            101: "Video owner has disabled embedding",
            150: "Video owner has disabled embedding",
            153: "Missing HTTP Referer or equivalent client identification",
          };
          setPlaying(false);
          if (errorSkipsRef.current < 3 && queueRef.current.length > 1) {
            errorSkipsRef.current += 1;
            notify(`Player error ${errorCode}: ${errorMessage[errorCode] ?? "Unknown YouTube player error"}. Skipping to the next track.`);
            void playNextRef.current();
          } else {
            notify(`YouTube player error ${errorCode}: ${errorMessage[errorCode] ?? "Unknown player error"}. Try another track or network.`);
          }
        },
        onAutoplayBlocked: () => {
          setPlaying(false);
          notify("YouTube blocked autoplay. Tap Play once to start this track.");
        },
      },
    });
  }, [notify, persistPlayback]);

  const playFromQueue = useCallback((index: number) => {
    const queue = queueRef.current;
    if (index < 0 || index >= queue.length) return;
    void playTrack(queue[index], queue);
  }, [playTrack]);

  const playNext = useCallback(async () => {
    const queue = queueRef.current;
    const index = queue.findIndex((t) => t.videoId === currentRef.current?.videoId);
    if (index >= 0 && index + 1 < queue.length) {
      await playTrack(queue[index + 1], queue);
    } else {
      setPlaying(false);
    }
  }, [playTrack]);
  const playNextRef = useRef(playNext);
  playNextRef.current = playNext;

  const playPrevious = useCallback(() => {
    const queue = queueRef.current;
    const index = queue.findIndex((t) => t.videoId === currentRef.current?.videoId);
    if (progress > 4 || index <= 0) {
      playerRef.current?.seekTo(0, true);
      setProgress(0);
      return;
    }
    playFromQueue(index - 1);
  }, [playFromQueue, progress]);

  const togglePlay = useCallback(() => {
    if (!currentRef.current) {
      const start = music.lastTrack ?? music.queue[0] ?? music.favourites[0];
      if (!start) { notify("Search for a song first 🎵"); return; }
      void playTrack(start, music.queue.length ? music.queue : music.favourites);
      return;
    }
    if (!playerRef.current) {
      void playTrack(currentRef.current);
      return;
    }
    if (playing) { wantPlayingRef.current = false; playerRef.current.pauseVideo(); }
    else { wantPlayingRef.current = true; playerRef.current.playVideo(); }
  }, [music.lastTrack, music.queue, music.favourites, notify, playTrack, playing]);

  const stop = useCallback(() => {
    wantPlayingRef.current = false;
    pendingTrackRef.current = null;
    playerRef.current?.stopVideo();
    setPlaying(false);
    setCurrent(null);
    setVideoExpanded(false);
  }, []);

  // Preload the YouTube IFrame API as soon as Music opens, so the first
  // tap can create/play the player inside the tap gesture. Without this,
  // the async script load breaks the gesture chain and iPhone Safari
  // silently blocks autoplay-with-sound.
  useEffect(() => {
    if (view !== "Music") return;
    void loadYouTubeApi().catch(() => { /* playTrack surfaces the error */ });
  }, [view]);

  useEffect(() => {
    if (current) document.documentElement.dataset.musicPlaying = "true";
    else delete document.documentElement.dataset.musicPlaying;
    onCurrentChange?.(Boolean(current));
    return () => { delete document.documentElement.dataset.musicPlaying; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  // Tell the shell what is playing so own-device presence can mirror it.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("prysm-music", { detail: { playing, title: current?.title } }));
  }, [playing, current]);

  // Progress ticker
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      try {
        setProgress(player.getCurrentTime() || 0);
        const total = player.getDuration() || 0;
        if (total > 0) setDuration(total);
      } catch { /* player not ready */ }
    }, 500);
    return () => window.clearInterval(id);
  }, [playing]);

  const runSearch = useCallback(async (query: string, autoplayFirst: boolean) => {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    try {
      const response = await fetch(`/api/youtube/search?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(15000) });
      const payload = await response.json().catch(() => ({})) as {
        configured?: boolean; results?: MusicTrack[]; error?: string;
      };
      if (response.status === 501 || payload.configured === false) {
        setSearchConfigured(false);
        setResults([]);
        notify("Search needs the free YouTube API key.");
        return;
      }
      setSearchConfigured(true);
      const found = Array.isArray(payload.results) ? payload.results : [];
      setResults(found);
      if (!found.length) notify("Nothing found. Try a different name.");
      else if (autoplayFirst) void playTrack(found[0], found);
    } catch {
      notify("Search failed. Check your connection and try again.");
    } finally {
      setSearching(false);
    }
  }, [notify, playTrack]);

  // Search-as-you-type suggestions: local (his own tracks) instantly,
  // YouTube's own list debounced via the suggest route.
  useEffect(() => {
    const q = searchQuery.trim();
    if (!suggestOpen || q.length < 2) { setSuggestions([]); setSuggestIndex(-1); return; }
    const local = localSearchSuggestions(q, musicRef.current);
    setSuggestions(local);
    const id = window.setTimeout(() => {
      void fetch(`/api/youtube/suggest?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(6000) })
        .then((response) => response.json())
        .then((payload: { suggestions?: string[] }) => {
          const remote = Array.isArray(payload.suggestions) ? payload.suggestions : [];
          setSuggestions(mergeSuggestions(local, remote));
        })
        .catch(() => { /* local suggestions already showing */ });
    }, 250);
    return () => window.clearTimeout(id);
  }, [searchQuery, suggestOpen]);

  const runImport = useCallback(async (input: string) => {
    const playlistId = parseYouTubePlaylistLink(input);
    if (!playlistId) {
      notify("That playlist link was not recognised. Paste the full YouTube playlist link.");
      return;
    }
    setImporting(true);
    setPendingImport(null);
    try {
      // Background queue first: create a job, poll its status. If the
      // queue is unavailable (501), fall back to the direct import.
      type ImportPayload = {
        configured?: boolean;
        playlist?: { name: string; sourcePlaylistId: string; tracks: MusicTrack[] };
        skipped?: number;
        truncated?: boolean;
        totalCount?: number;
        error?: string;
      };
      let response: Response | null = null;
      let payload: ImportPayload | null = null;
      try {
        const jobResponse = await fetch("/api/jobs", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "playlist-import", playlistId }),
          signal: AbortSignal.timeout(15000),
        });
        if (jobResponse.status === 202) {
          const { jobId } = await jobResponse.json() as { jobId: string };
          for (let attempt = 0; attempt < 45; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, 2000));
            const statusResponse = await fetch(`/api/jobs?id=${encodeURIComponent(jobId)}`, { signal: AbortSignal.timeout(10000) });
            if (!statusResponse.ok) break;
            const job = await statusResponse.json() as { status: string; result?: ImportPayload; error?: string };
            if (job.status === "done") { payload = job.result ?? {}; response = new Response(null, { status: 200 }); break; }
            if (job.status === "failed") { payload = job.result ?? { error: job.error }; response = new Response(null, { status: 502 }); break; }
          }
        }
      } catch { /* queue unreachable: direct import below */ }
      if (!response || !payload) {
        response = await fetch(`/api/youtube/playlist?list=${encodeURIComponent(playlistId)}`, { signal: AbortSignal.timeout(60000) });
        payload = await response.json().catch(() => ({})) as ImportPayload;
      }
      if (response.status === 501 || payload.configured === false) {
        setImportConfigured(false);
        notify("Playlist import needs the free YouTube API key — the same key used for search.");
        return;
      }
      setImportConfigured(true);
      if (!response.ok || !payload.playlist) {
        notify(
          payload.error === "playlist-not-found"
            ? "Playlist not found — it may be private or deleted. Use a public playlist link."
            : payload.error === "playlist-empty"
              ? "No playable tracks found in this playlist."
              : payload.error === "quota"
                ? "YouTube's daily limit is reached. Try again tomorrow."
                : "Playlist import failed. Check the link and try again.",
        );
        return;
      }
      const imported: ImportedPlaylist = {
        id: `yt-${payload.playlist.sourcePlaylistId}`,
        name: payload.playlist.name,
        sourcePlaylistId: payload.playlist.sourcePlaylistId,
        tracks: payload.playlist.tracks,
        importedAt: new Date().toISOString(),
      };
      const alreadySaved = musicRef.current.playlists.some(
        (playlist) => playlist.sourcePlaylistId === imported.sourcePlaylistId,
      );
      // Importing saves the complete playlist into Your Playlists at once,
      // deduped by source ID: re-importing updates the existing copy.
      setMusic((previous) => ({
        ...previous,
        playlists: [
          imported,
          ...previous.playlists.filter((playlist) => playlist.sourcePlaylistId !== imported.sourcePlaylistId),
        ].slice(0, 100),
      }));
      setPendingImport({
        name: payload.playlist.name,
        sourcePlaylistId: payload.playlist.sourcePlaylistId,
        tracks: payload.playlist.tracks,
        skipped: payload.skipped ?? 0,
        truncated: payload.truncated === true,
      });
      const skippedCount = payload.skipped ?? 0;
      const totalCount = payload.totalCount ?? imported.tracks.length + skippedCount;
      const detail = `${imported.tracks.length} of ${totalCount} tracks saved${skippedCount ? ` · ${skippedCount} skipped (private or embedding disabled)` : ""}${payload.truncated ? " · playlist is longer than the 1,000-track import limit" : ""}`;
      notify(alreadySaved
        ? `Already in Your Playlists · updated · ${imported.name} · ${detail}`
        : `Playlist saved to Your Playlists · ${imported.name} · ${detail}`);
    } catch {
      notify("Playlist import failed. Check your connection and try again.");
    } finally {
      setImporting(false);
    }
  }, [notify, setMusic]);

  // Command palette → music actions
  useEffect(() => {
    if (!command || command.nonce === handledCommandRef.current) return;
    handledCommandRef.current = command.nonce;
    if (command.kind === "stop") {
      playerRef.current?.pauseVideo();
      setPlaying(false);
      notify("Music stopped.");
    } else if (command.kind === "search") {
      setSearchQuery(command.query);
      void runSearch(command.query, true);
    } else if (command.kind === "import") {
      setImportInput(command.input);
      setImportOpen(true);
      void runImport(command.input);
    }
  }, [command, notify, playTrack, runSearch, runImport]);

  // Focus timer integration (opt-in toggle on the Music page)
  useEffect(() => {
    const wasRunning = previousFocusRef.current;
    previousFocusRef.current = focusRunning;
    if (!music.focusWithMusic || wasRunning === focusRunning) return;
    if (focusRunning) {
      if (currentRef.current && playerRef.current) playerRef.current.playVideo();
      else {
        const start = music.lastTrack ?? music.queue[0] ?? music.favourites[0];
        if (start) void playTrack(start, music.queue.length ? music.queue : music.favourites);
        else notify("Search for a song first to use focus music 🎵");
      }
    } else {
      playerRef.current?.pauseVideo();
    }
  }, [focusRunning, music.focusWithMusic, music.lastTrack, music.queue, music.favourites, notify, playTrack]);

  const addToQueue = (track: MusicTrack) => {
    if (music.queue.some((t) => t.videoId === track.videoId)) {
      notify("This track is already in the queue.");
      return;
    }
    setMusic((previous) => ({ ...previous, queue: [...previous.queue, track] }));
    notify("Added to queue · " + track.title);
  };

  const toggleFavourite = (track: MusicTrack) => {
    const isFavourite = music.favourites.some((t) => t.videoId === track.videoId);
    setMusic((previous) => ({
      ...previous,
      favourites: isFavourite
        ? previous.favourites.filter((t) => t.videoId !== track.videoId)
        : [track, ...previous.favourites],
    }));
    if (isFavourite) {
      const index = music.favourites.findIndex((t) => t.videoId === track.videoId);
      notify("Removed from Liked Songs.", () => setMusic((previous) => previous.favourites.some((t) => t.videoId === track.videoId) ? previous : {
        ...previous,
        favourites: [...previous.favourites.slice(0, index), track, ...previous.favourites.slice(index)],
      }));
    } else {
      notify("Added to Liked Songs.");
    }
  };

  const mergeTracks = (existing: MusicTrack[], incoming: MusicTrack[], max: number) => {
    const seen = new Set(existing.map((t) => t.videoId));
    return [...existing, ...incoming.filter((t) => !seen.has(t.videoId))].slice(0, max);
  };

  const importToQueue = (play: boolean) => {
    if (!pendingImport) return;
    const merged = mergeTracks(music.queue, pendingImport.tracks, 200);
    if (play && pendingImport.tracks.length) {
      void playTrack(pendingImport.tracks[0], mergeTracks(pendingImport.tracks, music.queue, 200));
    } else {
      setMusic((previous) => ({ ...previous, queue: merged }));
    }
    notify(`Added ${pendingImport.tracks.length} tracks to the queue 🎵`);
    setPendingImport(null);
    setImportInput("");
  };

  const importToFavourites = () => {
    if (!pendingImport) return;
    setMusic((previous) => ({
      ...previous,
      favourites: mergeTracks(pendingImport.tracks, previous.favourites, 500),
    }));
    notify(`Added ${pendingImport.tracks.length} tracks to Liked Songs.`);
    setPendingImport(null);
    setImportInput("");
  };


  const isFavourite = (track: MusicTrack) =>
    music.favourites.some((t) => t.videoId === track.videoId);

  const trackRow = (track: MusicTrack, actions: React.ReactNode, queue?: MusicTrack[]) => (
    <div className={`music-track-row ${current?.videoId === track.videoId ? "is-current" : ""}`} key={track.videoId}>
      <button type="button" className="music-track-main" onClick={() => void playTrack(track, queue)}>
        <Image src={trackThumbnail(track)} alt="" width={52} height={32} sizes="52px" loading="lazy" />
        <span className="music-track-text">
          <b>{track.title}</b>
          <small>{track.channel}{track.durationSeconds ? ` · ${formatTrackTime(track.durationSeconds)}` : ""}</small>
        </span>
        {current?.videoId === track.videoId && playing
          ? <span className="eq-bars" aria-hidden="true"><i /><i /><i /><i /></span>
          : <Play size={16} aria-hidden="true" />}
      </button>
      <span className="music-track-actions">{actions}</span>
    </div>
  );

  return (
    <>
      {view === "Music" && (
        <div className="page-content page-view-enter music-page-content">
        <div className="music-page">
          <div className="page-heading">
            <div>
              <div className="eyebrow">LISTEN WHILE YOU WORK</div>
              <h1>Music</h1>
              <p>Any song from YouTube, right inside PRYSM.</p>
            </div>
            <label className="music-focus-toggle">
              <input
                type="checkbox"
                checked={music.focusWithMusic}
                onChange={(e) => setMusic((previous) => ({ ...previous, focusWithMusic: e.target.checked }))}
              />
              Music with focus
            </label>
          </div>

          <section className="surface music-search-card">
            <form
              className="music-search-form"
              onSubmit={(e) => {
                e.preventDefault();
                const chosen = suggestIndex >= 0 ? suggestions[suggestIndex] : undefined;
                setSuggestOpen(false);
                if (chosen) setSearchQuery(chosen);
                void runSearch(chosen ?? searchQuery, false);
              }}
            >
              <Search size={16} />
              <span className="music-search-wrap">
                <input
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setSuggestOpen(true); setSuggestIndex(-1); }}
                  onFocus={() => setSuggestOpen(true)}
                  onBlur={() => window.setTimeout(() => setSuggestOpen(false), 150)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") { setSuggestOpen(false); setSuggestIndex(-1); }
                    else if (e.key === "ArrowDown" && suggestions.length) {
                      e.preventDefault();
                      setSuggestOpen(true);
                      setSuggestIndex((i) => Math.min(i + 1, suggestions.length - 1));
                    } else if (e.key === "ArrowUp" && suggestions.length) {
                      e.preventDefault();
                      setSuggestIndex((i) => Math.max(i - 1, -1));
                    }
                  }}
                  placeholder="Search songs — artists, titles, lofi…"
                  aria-label="Search songs on YouTube"
                  role="combobox"
                  aria-expanded={suggestOpen && suggestions.length > 0}
                  aria-controls="music-suggestions"
                  aria-activedescendant={suggestIndex >= 0 ? `music-suggestion-${suggestIndex}` : undefined}
                  autoComplete="off"
                />
                {suggestOpen && suggestions.length > 0 && (
                  <span className="music-suggestions" id="music-suggestions" role="listbox" aria-label="Search suggestions">
                    {suggestions.map((suggestion, index) => (
                      <button
                        key={suggestion}
                        id={`music-suggestion-${index}`}
                        type="button"
                        role="option"
                        aria-selected={index === suggestIndex}
                        className={index === suggestIndex ? "is-active" : ""}
                        onMouseEnter={() => setSuggestIndex(index)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setSearchQuery(suggestion);
                          setSuggestOpen(false);
                          void runSearch(suggestion, false);
                        }}
                      >
                        <Search size={14} /> {suggestion}
                      </button>
                    ))}
                  </span>
                )}
              </span>
              <button className="primary-button" type="submit" disabled={searching}>
                {searching ? "Searching…" : "Search"}
              </button>
            </form>
            {searchConfigured === false && (
              <p className="music-key-note">
                Search is off because the free YouTube API key is not set. To add it:
                Google Cloud Console → enable YouTube Data API v3 → create an API key → add it
                in Vercel project settings as <code>YOUTUBE_API_KEY</code> and redeploy.
                
              </p>
            )}
            {results.length > 0 && (
              <div className="music-results">
                <div className="eyebrow">SEARCH RESULTS</div>
                {results.map((track) => trackRow(track, (
                  <>
                    <button type="button" aria-label="Add to queue" onClick={() => addToQueue(track)}><Plus size={16} /></button>
                    <button type="button" aria-label={isFavourite(track) ? "Unlike song" : "Like song"} aria-pressed={isFavourite(track)} className={isFavourite(track) ? "is-favourite" : ""} onClick={() => toggleFavourite(track)}><Heart size={16} fill={isFavourite(track) ? "currentColor" : "none"} /></button>
                  </>
                )))}
              </div>
            )}
          </section>

          <div className="music-columns">
            <section className="surface">
              <div className="surface-head">
                <div><div className="eyebrow">UP NEXT</div><h3>Queue</h3></div>
                {music.queue.length > 0 && (
                  <button className="text-action" onClick={() => { const snapshot = music.queue; setMusic((p) => ({ ...p, queue: [] })); notify("Queue cleared.", () => setMusic((p) => ({ ...p, queue: snapshot }))); }}>Clear</button>
                )}
              </div>
              {music.queue.length === 0
                ? <EmptyState title="Queue is empty" text="Play a playlist or add songs from search."/>
                : <div className="music-scroll-list">{music.queue.map((track, index) => <SwipeRow key={track.videoId + index} onSwipeLeft={() => { setMusic((p) => ({ ...p, queue: p.queue.filter((_, i) => i !== index) })); notify("Removed from queue.", () => setMusic((p) => ({ ...p, queue: [...p.queue.slice(0, index), track, ...p.queue.slice(index)] }))); }} leftLabel="Remove">{trackRow(track, (
                  <>
                    <button type="button" aria-label={isFavourite(track) ? "Unlike song" : "Like song"} aria-pressed={isFavourite(track)} className={isFavourite(track) ? "is-favourite" : ""} onClick={() => toggleFavourite(track)}><Heart size={16} fill={isFavourite(track) ? "currentColor" : "none"} /></button>
                    <button
                      type="button" aria-label="Remove from queue"
                      onClick={() => { setMusic((p) => ({ ...p, queue: p.queue.filter((_, i) => i !== index) })); notify("Removed from queue.", () => setMusic((p) => ({ ...p, queue: [...p.queue.slice(0, index), track, ...p.queue.slice(index)] }))); }}
                    ><Trash2 size={16} /></button>
                  </>
                ))}</SwipeRow>)}</div>}
            </section>
            <section className="surface">
              <div className="surface-head">
                <div><div className="eyebrow">YOUR COLLECTION</div><h3>Liked Songs{music.favourites.length ? ` · ${music.favourites.length}` : ""}</h3></div>{music.favourites.length > 0 && (<button className="text-action" type="button" onClick={() => void playTrack(music.favourites[0], music.favourites)}>Play all</button>)}
              </div>
              {music.favourites.length === 0
                ? <EmptyState title="No liked songs yet" text="Tap the heart on any song."/>
                : <div className="music-scroll-list">{music.favourites.map((track) => <SwipeRow key={track.videoId} onSwipeLeft={() => toggleFavourite(track)} leftLabel="Unlike">{trackRow(track, (
                  <>
                    <button type="button" aria-label="Add to queue" onClick={() => addToQueue(track)}><Plus size={16} /></button>
                    <button type="button" aria-label="Unlike song" aria-pressed={true} className="is-favourite" onClick={() => toggleFavourite(track)}><Heart size={16} fill={isFavourite(track) ? "currentColor" : "none"} /></button>
                  </>
                ))}</SwipeRow>)}</div>}
            </section>
            <section className="surface music-playlists-col">
              <div className="surface-head">
                <div><div className="eyebrow">IMPORTED</div><h3>Your Playlists{music.playlists.length ? ` · ${music.playlists.length}` : ""}</h3></div>
              </div>
              {music.playlists.length === 0
                ? <EmptyState title="No playlists yet" text="Use the import row below to bring one in."/>
                : <div className="music-scroll-list music-playlist-list">{music.playlists.map((playlist) => (
                <div key={playlist.id} className="music-playlist-card music-playlist-card-saved">
                  <button
                    type="button"
                    className="music-playlist-play"
                    onClick={() => void playTrack(playlist.tracks[0], playlist.tracks)}
                    aria-label={`Play ${playlist.name}`}
                  >
                    <Image src={trackThumbnail(playlist.tracks[0])} alt="" width={64} height={40} sizes="64px" loading="lazy" />
                    <span><b>{playlist.name}</b><small>Imported · {playlist.tracks.length} tracks</small></span>
                    <Play size={16} />
                  </button>
                  <button
                    type="button"
                    className="music-playlist-delete"
                    aria-label={`Delete playlist ${playlist.name}`}
                    onClick={() => {
                      const index = music.playlists.findIndex((p) => p.id === playlist.id);
                      setMusic((previous) => ({
                        ...previous,
                        playlists: previous.playlists.filter((p) => p.id !== playlist.id),
                      }));
                      notify("Playlist deleted · " + playlist.name, () => setMusic((previous) => previous.playlists.some((p) => p.id === playlist.id) ? previous : {
                        ...previous,
                        playlists: [...previous.playlists.slice(0, index), playlist, ...previous.playlists.slice(index)],
                      }));
                    }}
                  ><Trash2 size={14} /></button>
                </div>
              ))}</div>}
            </section>
          </div>
          <section className="surface music-import-footer">
            <div className="music-import-footer-row">
              <span className="music-import-footer-copy">
                <b>Import your YouTube playlist</b>
                <small>Paste a playlist link — the complete playlist saves into Your Playlists.</small>
              </span>
              <button
                className="outline-button" type="button" aria-expanded={importOpen}
                onClick={() => setImportOpen((v) => !v)}
              >
                <Download size={14} /> {importOpen ? "Close" : "Import"}
              </button>
            </div>
            {importOpen && (
              <>
            <form
              className="music-link-form music-import-form"
              onSubmit={(e) => { e.preventDefault(); void runImport(importInput); }}
            >
              <Download size={16} />
              <input
                value={importInput}
                onChange={(e) => setImportInput(e.target.value)}
                placeholder="Paste a YouTube playlist link…"
                aria-label="Paste a YouTube playlist link to import"
              />
              <button className="outline-button" type="submit" disabled={importing || !importInput.trim()}>
                {importing ? "Importing…" : "Import"}
              </button>
            </form>
            {importConfigured === false && (
              <p className="music-key-note">
                Playlist import and search both need the free YouTube API key.
                Google Cloud Console → enable YouTube Data API v3 → create an API key →
                add it in Vercel project settings as <code>YOUTUBE_API_KEY</code> and
                redeploy. 
              </p>
            )}
            {pendingImport && (
              <div className="music-import-pending" role="status">
                <Image src={trackThumbnail(pendingImport.tracks[0])} alt="" width={72} height={44} sizes="72px" loading="lazy" />
                <span className="music-import-meta">
                  <b>{pendingImport.name}</b>
                  <small>
                    {pendingImport.tracks.length} tracks
                    {pendingImport.skipped > 0 ? ` · ${pendingImport.skipped} skipped (private or embedding disabled)` : ""}
                    {pendingImport.truncated ? " · first 1,000 imported" : ""}
                  </small>
                </span>
                <span className="music-import-actions">
                  <button className="primary-button" type="button" onClick={() => importToQueue(true)}>
                    <Play size={14} /> Play + queue
                  </button>
                  <button className="outline-button" type="button" onClick={() => importToQueue(false)}>
                    <ListPlus size={14} /> Add to queue
                  </button>
                  <button className="outline-button" type="button" onClick={importToFavourites}>
                    <Heart size={14} /> Liked Songs
                  </button>
                  <button className="music-mini-icon" type="button" aria-label="Cancel import" onClick={() => setPendingImport(null)}>
                    <X size={16} />
                  </button>
                </span>
              </div>
            )}
              </>
            )}
          </section>
        </div>
        </div>
      )}

      <div
        className={`music-miniplayer ${current ? "is-visible" : ""} ${videoExpanded ? "is-expanded" : ""}`}
        role="region"
        aria-label="Music player"
        aria-hidden={!current}
      >
        <div className="music-video-wrap">
          <div ref={hostRef} className="music-video-host" />
          {!current && <span className="music-video-placeholder"><Music2 size={18} /></span>}
        </div>
        {current && (
          <>
            <button type="button" className="music-mini-meta" onClick={() => go("Music")}>
              <b>{current.title}</b>
              <small>{current.channel || "YouTube"}</small>
            </button>
            <button
              type="button" className={`music-mini-icon music-mini-like ${isFavourite(current) ? "is-favourite" : ""}`}
              aria-label={isFavourite(current) ? "Unlike this song" : "Like this song"}
              aria-pressed={isFavourite(current)}
              onClick={() => toggleFavourite(current)}
            ><Heart size={16} fill={isFavourite(current) ? "currentColor" : "none"} /></button>
            <div className="music-mini-controls">
              <button type="button" aria-label="Previous track" onClick={playPrevious}><SkipBack size={16} /></button>
              <button type="button" className="music-mini-play" aria-label={playing ? "Pause" : "Play"} onClick={togglePlay}>
                {playing ? <Pause size={18} /> : <Play size={18} />}
              </button>
              <button type="button" aria-label="Next track" onClick={() => void playNext()}><SkipForward size={16} /></button>
            </div>
            <div className="music-mini-progress">
              <small>{formatTrackTime(progress)}</small>
              <input
                type="range" min={0} max={Math.max(1, duration)} step={1} value={Math.min(progress, duration || progress)}
                aria-label="Seek"
                onChange={(e) => {
                  const value = Number(e.target.value);
                  setProgress(value);
                  playerRef.current?.seekTo(value, true);
                }}
              />
              <small>{duration ? formatTrackTime(duration) : "–:––"}</small>
            </div>
            <label className="music-mini-volume">
              <Volume2 size={16} />
              <input
                type="range" min={0} max={100} value={music.volume} aria-label="Volume"
                onChange={(e) => {
                  const volume = Number(e.target.value);
                  playerRef.current?.setVolume(volume);
                  setMusic((previous) => ({ ...previous, volume }));
                }}
              />
            </label>
            <button
              type="button" className="music-mini-icon" aria-label="Open queue"
              onClick={() => go("Music")}
            ><ListMusic size={16} /></button>
            <button
              type="button" className="music-mini-icon" aria-label={videoExpanded ? "Shrink video" : "Expand video"}
              onClick={() => setVideoExpanded((v) => !v)}
            ><ChevronUp size={16} className={videoExpanded ? "is-flipped" : ""} /></button>
            <button type="button" className="music-mini-icon" aria-label="Stop music" onClick={stop}><X size={16} /></button>
          </>
        )}
      </div>
      {current && <div className="music-mini-spacer" aria-hidden="true" />}
    </>
  );
}
