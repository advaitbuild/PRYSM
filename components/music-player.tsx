"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Heart, ListMusic, Music2, Pause, Play, Plus, Search, SkipBack, SkipForward,
  Trash2, Volume2, X, ChevronUp, Download, ListPlus, Sparkles, RefreshCw,
} from "lucide-react";
import {
  MUSIC_MOODS, POPULAR_SEED_QUERIES,
  dedupeRecommendations, deriveRecommendationSeeds, formatTrackTime,
  isRecommendationCacheFresh, localSearchSuggestions, mergeSuggestions,
  ownedTrackIds, parseYouTubePlaylistLink, recommendationCacheKey, trackThumbnail,
  type ImportedPlaylist, type MusicMood, type MusicState, type MusicTrack,
} from "@/lib/music";

export type MusicCommand =
  | { nonce: number; kind: "search"; query: string }
  | { nonce: number; kind: "stop" }
  | { nonce: number; kind: "import"; input: string }
  | { nonce: number; kind: "recommend" }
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
  const [importInput, setImportInput] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importConfigured, setImportConfigured] = useState<boolean | null>(null);
  const [pendingImport, setPendingImport] = useState<
    (Omit<ImportedPlaylist, "id"> & { skipped: number; truncated: boolean }) | null
  >(null);
  const [mood, setMood] = useState<MusicMood>("tumhare-liye");
  const [recommendations, setRecommendations] = useState<MusicTrack[]>([]);
  const [recoLabel, setRecoLabel] = useState("Tumhare liye");
  const [recoLoading, setRecoLoading] = useState(false);
  const [recoConfigured, setRecoConfigured] = useState<boolean | null>(null);
  const [related, setRelated] = useState<MusicTrack[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestIndex, setSuggestIndex] = useState(-1);
  const recoLoadedKeyRef = useRef<string>("");
  const musicRef = useRef(music);
  musicRef.current = music;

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
    setMusic((previous) => ({
      ...previous,
      queue,
      lastTrack: track,
      recentlyPlayed: [track, ...previous.recentlyPlayed.filter((t) => t.videoId !== track.videoId)].slice(0, 50),
    }));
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
      const start = music.lastTrack ?? music.queue[0] ?? music.favourites[0];
      if (!start) { notify("Pehle search karke koi gaana lagao 🎵"); return; }
      void playTrack(start, music.queue.length ? music.queue : music.favourites);
      return;
    }
    if (!playerRef.current) {
      void playTrack(currentRef.current);
      return;
    }
    if (playing) playerRef.current.pauseVideo();
    else playerRef.current.playVideo();
  }, [music.lastTrack, music.queue, music.favourites, notify, playTrack, playing]);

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

  const fetchRecommendationTracks = useCallback(async (seeds: string[], refresh: boolean) => {
    const response = await fetch(
      `/api/youtube/recommendations?seeds=${encodeURIComponent(seeds.join("|"))}${refresh ? "&refresh=1" : ""}`,
    );
    const payload = await response.json().catch(() => ({})) as {
      configured?: boolean; results?: MusicTrack[]; error?: string;
    };
    return { response, payload };
  }, []);

  const loadRecommendations = useCallback(async (nextMood: MusicMood, refresh: boolean) => {
    const state = musicRef.current;
    const personalSeeds = deriveRecommendationSeeds(state);
    const moodQuery = MUSIC_MOODS.find((m) => m.id === nextMood)?.query ?? "";
    const seeds = nextMood === "tumhare-liye"
      ? (personalSeeds.length ? personalSeeds : POPULAR_SEED_QUERIES.slice(0, 3))
      : [moodQuery, ...personalSeeds.slice(0, 1)];
    const label = nextMood === "tumhare-liye"
      ? (personalSeeds.length ? "Tumhare liye" : "Popular abhi")
      : (MUSIC_MOODS.find((m) => m.id === nextMood)?.label ?? "Tumhare liye");
    const key = recommendationCacheKey(nextMood, seeds);
    if (!refresh && recoLoadedKeyRef.current === key && recommendations.length) return;
    recoLoadedKeyRef.current = key;
    setRecoLabel(label);

    // Workspace cache (6h TTL): opening Music again costs no quota.
    if (!refresh && isRecommendationCacheFresh(state.recommendationCache, key)) {
      setRecoConfigured(true);
      setRecommendations(dedupeRecommendations(state.recommendationCache!.tracks, ownedTrackIds(state)));
      return;
    }

    setRecoLoading(true);
    try {
      const { response, payload } = await fetchRecommendationTracks(seeds, refresh);
      if (response.status === 501 || payload.configured === false) {
        setRecoConfigured(false);
        setRecommendations([]);
        return;
      }
      setRecoConfigured(true);
      if (!response.ok) {
        if (payload.error === "quota") notify("YouTube ki aaj ki limit khatam ho gayi. Recommendations kal fresh milengi.");
        return;
      }
      const tracks = Array.isArray(payload.results) ? payload.results : [];
      setRecommendations(dedupeRecommendations(tracks, ownedTrackIds(musicRef.current)));
      setMusic((previous) => ({
        ...previous,
        recommendationCache: { key, label, fetchedAt: new Date().toISOString(), tracks: tracks.slice(0, 30) },
      }));
    } catch {
      // Recommendations are an enhancement; the rest of Music keeps working.
    } finally {
      setRecoLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchRecommendationTracks, notify, setMusic]);

  // Load recommendations when the Music page opens / mood changes.
  useEffect(() => {
    if (view !== "Music") return;
    void loadRecommendations(mood, false);
  }, [view, mood, loadRecommendations]);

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
        notify("Search ke liye free YouTube key chahiye.");
        return;
      }
      setSearchConfigured(true);
      const found = Array.isArray(payload.results) ? payload.results : [];
      setResults(found);
      if (!found.length) notify("Kuch nahi mila. Dusra naam try karo.");
      else if (autoplayFirst) void playTrack(found[0], found);
      // "Isse milta-julta": related recommendations from the top result.
      if (found.length) {
        const top = found[0];
        const relatedSeeds = [
          top.channel ? `${top.channel} songs` : "",
          `${q} similar songs`,
        ].filter(Boolean);
        void fetchRecommendationTracks(relatedSeeds, false)
          .then(({ response: relResponse, payload: relPayload }) => {
            if (!relResponse.ok || !Array.isArray(relPayload.results)) return;
            const exclude = new Set([...found.map((t) => t.videoId), ...ownedTrackIds(musicRef.current)]);
            setRelated(dedupeRecommendations(relPayload.results, exclude, 8));
          })
          .catch(() => { /* related is optional */ });
      } else {
        setRelated([]);
      }
    } catch {
      notify("Search nahi ho paya. Connection check karke phir try karo.");
    } finally {
      setSearching(false);
    }
  }, [notify, playTrack, fetchRecommendationTracks]);

  // Search-as-you-type suggestions: local (his own tracks) instantly,
  // YouTube's own list debounced via the suggest route.
  useEffect(() => {
    const q = searchQuery.trim();
    if (!suggestOpen || q.length < 2) { setSuggestions([]); setSuggestIndex(-1); return; }
    const local = localSearchSuggestions(q, musicRef.current);
    setSuggestions(local);
    const id = window.setTimeout(() => {
      void fetch(`/api/youtube/suggest?q=${encodeURIComponent(q)}`)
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
    } else if (command.kind === "search") {
      setSearchQuery(command.query);
      void runSearch(command.query, true);
    } else if (command.kind === "import") {
      setImportInput(command.input);
      setImportOpen(true);
      void runImport(command.input);
    } else if (command.kind === "recommend") {
      setMood("tumhare-liye");
      recoLoadedKeyRef.current = "";
      void loadRecommendations("tumhare-liye", true);
      window.setTimeout(() => {
        document.getElementById("music-recommendations")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    }
  }, [command, notify, playTrack, runSearch, runImport, loadRecommendations]);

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
        else notify("Focus music ke liye pehle search karke koi gaana lagao 🎵");
      }
    } else {
      playerRef.current?.pauseVideo();
    }
  }, [focusRunning, music.focusWithMusic, music.lastTrack, music.queue, music.favourites, notify, playTrack]);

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
              onSubmit={(e) => {
                e.preventDefault();
                const chosen = suggestIndex >= 0 ? suggestions[suggestIndex] : undefined;
                setSuggestOpen(false);
                if (chosen) setSearchQuery(chosen);
                void runSearch(chosen ?? searchQuery, false);
              }}
            >
              <Search size={17} />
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
                  placeholder="Gaana search karo — tum hi ho, pasoori, lofi…"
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
                        <Search size={13} /> {suggestion}
                      </button>
                    ))}
                  </span>
                )}
              </span>
              <button className="primary-button" type="submit" disabled={searching}>
                {searching ? "Dhoondh raha hoon…" : "Search"}
              </button>
            </form>
            {searchConfigured === false && (
              <p className="music-key-note">
                Search abhi band hai kyunki free YouTube API key nahi lagi hai. Key lagane ke liye:
                Google Cloud Console → YouTube Data API v3 enable karo → API key banao → Vercel
                project settings mein <code>YOUTUBE_API_KEY</code> naam se add karke redeploy karo.
                
              </p>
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
            {related.length > 0 && (
              <div className="music-results music-related">
                <div className="eyebrow">ISSE MILTA-JULTA</div>
                {related.map((track) => trackRow(track, (
                  <>
                    <button type="button" aria-label="Add to queue" onClick={() => addToQueue(track)}><Plus size={15} /></button>
                    <button type="button" aria-label="Toggle favourite" className={isFavourite(track) ? "is-favourite" : ""} onClick={() => toggleFavourite(track)}><Heart size={15} /></button>
                  </>
                )))}
              </div>
            )}
          </section>

          <section className="surface music-recommendations" id="music-recommendations">
            <div className="surface-head">
              <div>
                <div className="eyebrow"><Sparkles size={12} /> RECOMMENDATIONS</div>
                <h3>{recoLabel}</h3>
              </div>
              <button
                className="outline-button" type="button" disabled={recoLoading}
                onClick={() => { recoLoadedKeyRef.current = ""; void loadRecommendations(mood, true); }}
              >
                <RefreshCw size={14} className={recoLoading ? "is-spinning" : ""} />
                {recoLoading ? "La raha hoon…" : "Aur dikhao"}
              </button>
            </div>
            <div className="music-mood-chips" role="tablist" aria-label="Recommendation mood">
              {MUSIC_MOODS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={mood === item.id}
                  className={mood === item.id ? "is-active" : ""}
                  onClick={() => { recoLoadedKeyRef.current = ""; setMood(item.id); }}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {recoConfigured === false ? (
              <p className="music-key-note">
                Recommendations ke liye free YouTube API key chahiye. Google Cloud Console →
                YouTube Data API v3 enable karo → API key banao → Vercel project settings mein
                {" "}<code>YOUTUBE_API_KEY</code> naam se add karke redeploy karo.
              </p>
            ) : recoLoading && recommendations.length === 0 ? (
              <p className="music-empty">Tumhare liye gaane dhoondh raha hoon…</p>
            ) : recommendations.length === 0 ? (
              <p className="music-empty">
                Abhi recommendations nahi mile. Koi gaana search karke chalao ya favourite karo —
                phir yahan tumhare taste ke hisaab se gaane aayenge.
              </p>
            ) : (
              <div className="music-reco-grid">
                {recommendations.map((track) => (
                  <div key={track.videoId} className={`music-reco-card ${current?.videoId === track.videoId ? "is-current" : ""}`}>
                    <button
                      type="button" className="music-reco-play"
                      onClick={() => void playTrack(track, recommendations)}
                      aria-label={`Play ${track.title}`}
                    >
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
                    <span className="music-track-actions">
                      <button type="button" aria-label="Add to queue" onClick={() => addToQueue(track)}><Plus size={15} /></button>
                      <button type="button" aria-label="Toggle favourite" className={isFavourite(track) ? "is-favourite" : ""} onClick={() => toggleFavourite(track)}><Heart size={15} /></button>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {music.playlists.length > 0 && (
          <section className="surface music-playlists">
            <div className="surface-head">
              <div><div className="eyebrow">TUMHARI PLAYLISTS</div><h3>Imported playlists</h3></div>
            </div>
            <div className="music-playlist-grid">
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
            <p className="music-empty">Imported playlists tumhare account ke saath sync hoti hain.</p>
          </section>
          )}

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
          <section className="surface music-import-footer">
            <div className="music-import-footer-row">
              <span className="music-import-footer-copy">
                <b>Apni YouTube playlist lao</b>
                <small>Apni playlist ka link daalo, saare gaane PRYSM mein aa jayenge.</small>
              </span>
              <button
                className="outline-button" type="button" aria-expanded={importOpen}
                onClick={() => setImportOpen((v) => !v)}
              >
                <Download size={14} /> {importOpen ? "Band karo" : "Import"}
              </button>
            </div>
            {importOpen && (
              <>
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
                redeploy karo. 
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
