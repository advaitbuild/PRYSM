"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Heart, ListMusic, Music2, Pause, Play, Plus, Search, SkipBack, SkipForward,
  Trash2, Volume2, X, ChevronUp, Link2, Download, ListPlus,
} from "lucide-react";
import {
  CURATED_PLAYLISTS, curatedPlaylistById, formatTrackTime, parseYouTubeLink,
  parseYouTubePlaylistLink, trackThumbnail,
  type ImportedPlaylist, type MusicState, type MusicTrack,
} from "@/lib/music";

export type MusicCommand =
  | { nonce: number; kind: "search"; query: string }
  | { nonce: number; kind: "playlist"; playlistId: string }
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
  ytApiPromise = new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { previous?.(); resolve(); };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    document.head.appendChild(script);
  });
  return ytApiPromise;
}

export function MusicPlayer({
  music, setMusic, view, go, notify, command, focusRunning,
}: {
  music: MusicState;
  setMusic: (updater: (previous: MusicState) => MusicState) => void;
  view: string;
  go: (view: string) => void;
  notify: (message: string) => void;
  command: MusicCommand | null;
  focusRunning: boolean;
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
  const [linkInput, setLinkInput] = useState("");
  const [importInput, setImportInput] = useState("");
  const [importing, setImporting] = useState(false);
  const [importConfigured, setImportConfigured] = useState<boolean | null>(null);
  const [pendingImport, setPendingImport] = useState<
    (Omit<ImportedPlaylist, "id"> & { skipped: number; truncated: boolean }) | null
  >(null);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const currentRef = useRef<MusicTrack | null>(null);
  const queueRef = useRef<MusicTrack[]>(music.queue);
  const errorSkipsRef = useRef(0);
  const handledCommandRef = useRef(0);
  const previousFocusRef = useRef(focusRunning);
  queueRef.current = music.queue;
  currentRef.current = current;

  const persistPlayback = useCallback((track: MusicTrack, queue: MusicTrack[]) => {
    setMusic((previous) => ({ ...previous, queue, lastTrack: track }));
  }, [setMusic]);

  const playTrack = useCallback(async (track: MusicTrack, queue?: MusicTrack[]) => {
    const nextQueue = queue ?? queueRef.current;
    setCurrent(track);
    setProgress(0);
    setDuration(track.durationSeconds ?? 0);
    persistPlayback(track, nextQueue.some((t) => t.videoId === track.videoId) ? nextQueue : [track, ...nextQueue]);
    await loadYouTubeApi();
    if (!window.YT?.Player || !hostRef.current) return;
    if (playerRef.current) {
      playerRef.current.loadVideoById(track.videoId);
      playerRef.current.playVideo();
      return;
    }
    playerRef.current = new window.YT.Player(hostRef.current, {
      host: "https://www.youtube-nocookie.com",
      videoId: track.videoId,
      playerVars: { autoplay: 1, rel: 0, modestbranding: 1, playsinline: 1 },
      events: {
        onReady: (event: { target: YTPlayer }) => {
          event.target.setVolume(music.volume);
          event.target.playVideo();
        },
        onStateChange: (event: { data: number }) => {
          const states = window.YT?.PlayerState;
          if (!states) return;
          if (event.data === states.PLAYING) { setPlaying(true); errorSkipsRef.current = 0; }
          if (event.data === states.PAUSED) setPlaying(false);
          if (event.data === states.ENDED) void playNextRef.current();
        },
        onError: () => {
          // 100 not found, 101/150 embedding disabled, 2/5 player errors.
          setPlaying(false);
          if (errorSkipsRef.current < 3 && queueRef.current.length > 1) {
            errorSkipsRef.current += 1;
            notify("Ye gaana yahan nahi chal sakta, agla laga raha hoon.");
            void playNextRef.current();
          } else {
            notify("Ye gaana PRYSM mein nahi chal sakta (embed band hai). Dusra try karo.");
          }
        },
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      const start = music.lastTrack ?? CURATED_PLAYLISTS[0].tracks[0];
      void playTrack(start, music.queue.length ? music.queue : CURATED_PLAYLISTS[0].tracks);
      return;
    }
    if (!playerRef.current) {
      void playTrack(currentRef.current);
      return;
    }
    if (playing) playerRef.current.pauseVideo();
    else playerRef.current.playVideo();
  }, [music.lastTrack, music.queue, playTrack, playing]);

  const stop = useCallback(() => {
    playerRef.current?.stopVideo();
    setPlaying(false);
    setCurrent(null);
    setVideoExpanded(false);
  }, []);

  useEffect(() => {
    if (current) document.documentElement.dataset.musicPlaying = "true";
    else delete document.documentElement.dataset.musicPlaying;
    return () => { delete document.documentElement.dataset.musicPlaying; };
  }, [current]);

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
      const response = await fetch(`/api/youtube/search?q=${encodeURIComponent(q)}`);
      const payload = await response.json().catch(() => ({})) as {
        configured?: boolean; results?: MusicTrack[]; error?: string;
      };
      if (response.status === 501 || payload.configured === false) {
        setSearchConfigured(false);
        setResults([]);
        notify("Search ke liye free YouTube key chahiye — neeche playlists aur link paste se gaane chalenge.");
        return;
      }
      setSearchConfigured(true);
      const found = Array.isArray(payload.results) ? payload.results : [];
      setResults(found);
      if (!found.length) notify("Kuch nahi mila. Dusra naam try karo.");
      else if (autoplayFirst) void playTrack(found[0], found);
    } catch {
      notify("Search nahi ho paya. Connection check karke phir try karo.");
    } finally {
      setSearching(false);
    }
  }, [notify, playTrack]);

  const runImport = useCallback(async (input: string) => {
    const playlistId = parseYouTubePlaylistLink(input);
    if (!playlistId) {
      notify("Ye playlist link samajh nahi aaya. YouTube playlist ka poora link paste karo.");
      return;
    }
    setImporting(true);
    setPendingImport(null);
    try {
      const response = await fetch(`/api/youtube/playlist?list=${encodeURIComponent(playlistId)}`);
      const payload = await response.json().catch(() => ({})) as {
        configured?: boolean;
        playlist?: { name: string; sourcePlaylistId: string; tracks: MusicTrack[] };
        skipped?: number;
        truncated?: boolean;
        error?: string;
      };
      if (response.status === 501 || payload.configured === false) {
        setImportConfigured(false);
        notify("Playlist import ke liye free YouTube key chahiye — search wala hi key lagega.");
        return;
      }
      setImportConfigured(true);
      if (!response.ok || !payload.playlist) {
        notify(
          payload.error === "playlist-not-found"
            ? "Ye playlist nahi mili — private ya delete ho gayi hogi. Public playlist ka link do."
            : payload.error === "playlist-empty"
              ? "Is playlist mein chalane layak gaane nahi mile."
              : payload.error === "quota"
                ? "YouTube ki aaj ki limit khatam ho gayi. Kal phir try karo."
                : "Playlist import nahi ho paya. Link check karke phir try karo.",
        );
        return;
      }
      setPendingImport({
        name: payload.playlist.name,
        sourcePlaylistId: payload.playlist.sourcePlaylistId,
        tracks: payload.playlist.tracks,
        skipped: payload.skipped ?? 0,
        truncated: payload.truncated === true,
      });
      notify(`Playlist mil gayi · ${payload.playlist.name} · ${payload.playlist.tracks.length} gaane`);
    } catch {
      notify("Playlist import nahi ho paya. Connection check karke phir try karo.");
    } finally {
      setImporting(false);
    }
  }, [notify]);

  // Command palette → music actions
  useEffect(() => {
    if (!command || command.nonce === handledCommandRef.current) return;
    handledCommandRef.current = command.nonce;
    if (command.kind === "stop") {
      playerRef.current?.pauseVideo();
      setPlaying(false);
      notify("Music band kar diya.");
    } else if (command.kind === "playlist") {
      const playlist = curatedPlaylistById(command.playlistId);
      if (playlist) {
        notify(`${playlist.name} playlist laga di 🎵`);
        void playTrack(playlist.tracks[0], playlist.tracks);
      }
    } else if (command.kind === "search") {
      setSearchQuery(command.query);
      void runSearch(command.query, true);
    } else if (command.kind === "import") {
      setImportInput(command.input);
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
        const playlist = curatedPlaylistById("focus") ?? CURATED_PLAYLISTS[0];
        void playTrack(music.lastTrack ?? playlist.tracks[0],
          music.queue.length ? music.queue : playlist.tracks);
      }
    } else {
      playerRef.current?.pauseVideo();
    }
  }, [focusRunning, music.focusWithMusic, music.lastTrack, music.queue, playTrack]);

  const addToQueue = (track: MusicTrack) => {
    if (music.queue.some((t) => t.videoId === track.videoId)) {
      notify("Ye gaana queue mein pehle se hai.");
      return;
    }
    setMusic((previous) => ({ ...previous, queue: [...previous.queue, track] }));
    notify("Queue mein add ho gaya · " + track.title);
  };

  const toggleFavourite = (track: MusicTrack) => {
    const isFavourite = music.favourites.some((t) => t.videoId === track.videoId);
    setMusic((previous) => ({
      ...previous,
      favourites: isFavourite
        ? previous.favourites.filter((t) => t.videoId !== track.videoId)
        : [track, ...previous.favourites],
    }));
    notify(isFavourite ? "Favourites se hata diya." : "Favourite bana diya ❤️");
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
    notify(`Queue mein ${pendingImport.tracks.length} gaane add ho gaye 🎵`);
    setPendingImport(null);
    setImportInput("");
  };

  const saveImportedPlaylist = () => {
    if (!pendingImport) return;
    const saved: ImportedPlaylist = {
      id: `yt-${pendingImport.sourcePlaylistId}`,
      name: pendingImport.name,
      sourcePlaylistId: pendingImport.sourcePlaylistId,
      tracks: pendingImport.tracks,
      importedAt: new Date().toISOString(),
    };
    setMusic((previous) => ({
      ...previous,
      playlists: [saved, ...previous.playlists.filter((p) => p.sourcePlaylistId !== saved.sourcePlaylistId)].slice(0, 50),
    }));
    notify(`Playlist save ho gayi · ${saved.name}`);
    setPendingImport(null);
    setImportInput("");
  };

  const importToFavourites = () => {
    if (!pendingImport) return;
    setMusic((previous) => ({
      ...previous,
      favourites: mergeTracks(pendingImport.tracks, previous.favourites, 500),
    }));
    notify(`${pendingImport.tracks.length} gaane favourites mein add ho gaye ❤️`);
    setPendingImport(null);
    setImportInput("");
  };

  const playPastedLink = async () => {
    const videoId = parseYouTubeLink(linkInput);
    if (!videoId) {
      notify("Ye YouTube link samajh nahi aaya. Poora link paste karo.");
      return;
    }
    let track: MusicTrack = { videoId, title: "YouTube track", channel: "" };
    try {
      const response = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      );
      if (response.ok) {
        const data = await response.json() as { title?: string; author_name?: string; thumbnail_url?: string };
        track = {
          videoId,
          title: data.title ?? track.title,
          channel: data.author_name ?? "",
          thumbnail: data.thumbnail_url,
        };
      }
    } catch { /* title fallback stays */ }
    setLinkInput("");
    void playTrack(track, [track, ...music.queue.filter((t) => t.videoId !== videoId)]);
  };

  const isFavourite = (track: MusicTrack) =>
    music.favourites.some((t) => t.videoId === track.videoId);

  const trackRow = (track: MusicTrack, actions: React.ReactNode) => (
    <div className={`music-track-row ${current?.videoId === track.videoId ? "is-current" : ""}`} key={track.videoId}>
      <button type="button" className="music-track-main" onClick={() => void playTrack(track)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={trackThumbnail(track)} alt="" loading="lazy" />
        <span>
          <b>{track.title}</b>
          <small>{track.channel}{track.durationSeconds ? ` · ${formatTrackTime(track.durationSeconds)}` : ""}</small>
        </span>
        {current?.videoId === track.videoId && playing
          ? <span className="music-eq" aria-hidden="true"><i /><i /><i /></span>
          : <Play size={15} />}
      </button>
      <span className="music-track-actions">{actions}</span>
    </div>
  );

  return (
    <>
      {view === "Music" && (
        <div className="page-content page-view-enter">
        <div className="music-page">
          <div className="page-heading">
            <div>
              <div className="eyebrow">SUNO, KAAM KARO</div>
              <h1>Music</h1>
              <p>Koi bhi gaana YouTube se, seedha PRYSM ke andar.</p>
            </div>
            <label className="music-focus-toggle">
              <input
                type="checkbox"
                checked={music.focusWithMusic}
                onChange={(e) => setMusic((previous) => ({ ...previous, focusWithMusic: e.target.checked }))}
              />
              Focus ke saath music
            </label>
          </div>

          <section className="surface music-search-card">
            <form
              className="music-search-form"
              onSubmit={(e) => { e.preventDefault(); void runSearch(searchQuery, false); }}
            >
              <Search size={17} />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Gaana search karo — tum hi ho, pasoori, lofi…"
                aria-label="Search songs on YouTube"
              />
              <button className="primary-button" type="submit" disabled={searching}>
                {searching ? "Dhoondh raha hoon…" : "Search"}
              </button>
            </form>
            {searchConfigured === false && (
              <p className="music-key-note">
                Search abhi band hai kyunki free YouTube API key nahi lagi hai. Key lagane ke liye:
                Google Cloud Console → YouTube Data API v3 enable karo → API key banao → Vercel
                project settings mein <code>YOUTUBE_API_KEY</code> naam se add karke redeploy karo.
                Tab tak neeche wali playlists aur link paste karke koi bhi gaana chalega.
              </p>
            )}
            <div className="music-link-form">
              <Link2 size={15} />
              <input
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                placeholder="Ya YouTube link paste karo…"
                aria-label="Paste a YouTube link"
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void playPastedLink(); } }}
              />
              <button className="outline-button" type="button" onClick={() => void playPastedLink()}>Play</button>
            </div>
            <form
              className="music-link-form music-import-form"
              onSubmit={(e) => { e.preventDefault(); void runImport(importInput); }}
            >
              <Download size={15} />
              <input
                value={importInput}
                onChange={(e) => setImportInput(e.target.value)}
                placeholder="YouTube playlist import karo — playlist ka link paste karo…"
                aria-label="Paste a YouTube playlist link to import"
              />
              <button className="outline-button" type="submit" disabled={importing || !importInput.trim()}>
                {importing ? "Import ho raha hai…" : "Import"}
              </button>
            </form>
            {importConfigured === false && (
              <p className="music-key-note">
                Playlist import aur search dono ke liye free YouTube API key chahiye.
                Google Cloud Console → YouTube Data API v3 enable karo → API key banao →
                Vercel project settings mein <code>YOUTUBE_API_KEY</code> naam se add karke
                redeploy karo. Tab tak single gaane ka link paste karke aur neeche wali
                playlists se music chalega.
              </p>
            )}
            {pendingImport && (
              <div className="music-import-pending" role="status">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={trackThumbnail(pendingImport.tracks[0])} alt="" loading="lazy" />
                <span className="music-import-meta">
                  <b>{pendingImport.name}</b>
                  <small>
                    {pendingImport.tracks.length} gaane
                    {pendingImport.skipped > 0 ? ` · ${pendingImport.skipped} skip hue (private/embed band)` : ""}
                    {pendingImport.truncated ? " · pehle 200 liye hain" : ""}
                  </small>
                </span>
                <span className="music-import-actions">
                  <button className="primary-button" type="button" onClick={() => importToQueue(true)}>
                    <Play size={14} /> Play + queue
                  </button>
                  <button className="outline-button" type="button" onClick={() => importToQueue(false)}>
                    <ListPlus size={14} /> Queue mein daalo
                  </button>
                  <button className="outline-button" type="button" onClick={saveImportedPlaylist}>
                    <Download size={14} /> Playlist save karo
                  </button>
                  <button className="outline-button" type="button" onClick={importToFavourites}>
                    <Heart size={14} /> Favourites
                  </button>
                  <button className="music-mini-icon" type="button" aria-label="Cancel import" onClick={() => setPendingImport(null)}>
                    <X size={15} />
                  </button>
                </span>
              </div>
            )}
            {results.length > 0 && (
              <div className="music-results">
                <div className="eyebrow">SEARCH RESULTS</div>
                {results.map((track) => trackRow(track, (
                  <>
                    <button type="button" aria-label="Add to queue" onClick={() => addToQueue(track)}><Plus size={15} /></button>
                    <button type="button" aria-label="Toggle favourite" className={isFavourite(track) ? "is-favourite" : ""} onClick={() => toggleFavourite(track)}><Heart size={15} /></button>
                  </>
                )))}
              </div>
            )}
          </section>

          <section className="surface music-playlists">
            <div className="surface-head">
              <div><div className="eyebrow">READY-MADE</div><h3>Playlists</h3></div>
            </div>
            <div className="music-playlist-grid">
              {CURATED_PLAYLISTS.map((playlist) => (
                <button
                  key={playlist.id}
                  type="button"
                  className="music-playlist-card"
                  onClick={() => void playTrack(playlist.tracks[0], playlist.tracks)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={trackThumbnail(playlist.tracks[0])} alt="" loading="lazy" />
                  <span><b>{playlist.name}</b><small>{playlist.note} · {playlist.tracks.length} tracks</small></span>
                  <Play size={16} />
                </button>
              ))}
              {music.playlists.map((playlist) => (
                <div key={playlist.id} className="music-playlist-card music-playlist-card-saved">
                  <button
                    type="button"
                    className="music-playlist-play"
                    onClick={() => void playTrack(playlist.tracks[0], playlist.tracks)}
                    aria-label={`Play ${playlist.name}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={trackThumbnail(playlist.tracks[0])} alt="" loading="lazy" />
                    <span><b>{playlist.name}</b><small>Imported · {playlist.tracks.length} tracks</small></span>
                    <Play size={16} />
                  </button>
                  <button
                    type="button"
                    className="music-playlist-delete"
                    aria-label={`Delete playlist ${playlist.name}`}
                    onClick={() => {
                      setMusic((previous) => ({
                        ...previous,
                        playlists: previous.playlists.filter((p) => p.id !== playlist.id),
                      }));
                      notify("Playlist hata di · " + playlist.name);
                    }}
                  ><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
            {music.playlists.length > 0 && (
              <p className="music-empty">Imported playlists tumhare account ke saath sync hoti hain.</p>
            )}
          </section>

          <div className="music-columns">
            <section className="surface">
              <div className="surface-head">
                <div><div className="eyebrow">UP NEXT</div><h3>Queue</h3></div>
                {music.queue.length > 0 && (
                  <button className="text-action" onClick={() => setMusic((p) => ({ ...p, queue: [] }))}>Clear</button>
                )}
              </div>
              {music.queue.length === 0
                ? <p className="music-empty">Queue khaali hai. Playlist lagao ya search se gaane add karo.</p>
                : music.queue.map((track, index) => trackRow(track, (
                  <>
                    <button type="button" aria-label="Toggle favourite" className={isFavourite(track) ? "is-favourite" : ""} onClick={() => toggleFavourite(track)}><Heart size={15} /></button>
                    <button
                      type="button" aria-label="Remove from queue"
                      onClick={() => setMusic((p) => ({ ...p, queue: p.queue.filter((_, i) => i !== index) }))}
                    ><Trash2 size={15} /></button>
                  </>
                )))}
            </section>
            <section className="surface">
              <div className="surface-head">
                <div><div className="eyebrow">DIL KE PAAS</div><h3>Favourites</h3></div>
              </div>
              {music.favourites.length === 0
                ? <p className="music-empty">Abhi koi favourite nahi. Gaane pe dil wala button dabao.</p>
                : music.favourites.map((track) => trackRow(track, (
                  <>
                    <button type="button" aria-label="Add to queue" onClick={() => addToQueue(track)}><Plus size={15} /></button>
                    <button type="button" aria-label="Remove favourite" className="is-favourite" onClick={() => toggleFavourite(track)}><Heart size={15} /></button>
                  </>
                )))}
            </section>
          </div>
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
            <div className="music-mini-controls">
              <button type="button" aria-label="Previous track" onClick={playPrevious}><SkipBack size={17} /></button>
              <button type="button" className="music-mini-play" aria-label={playing ? "Pause" : "Play"} onClick={togglePlay}>
                {playing ? <Pause size={18} /> : <Play size={18} />}
              </button>
              <button type="button" aria-label="Next track" onClick={() => void playNext()}><SkipForward size={17} /></button>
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
              <Volume2 size={15} />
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
