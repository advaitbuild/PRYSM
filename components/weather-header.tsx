"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readCache, writeCache } from "@/lib/swr-cache";
import {
  isCoarseFix, openMeteoSuggestions, parseSavedPlace, photonSuggestions,
  placeLabel, suggestionDetail, suggestionToPlace,
  type PlaceSuggestion, type WeatherPlace,
} from "@/lib/weather-location";
import { LocateFixed, MapPin, RefreshCw, Search, X } from "lucide-react";
import type { WeatherReading } from "@/lib/weather";

type WeatherState = WeatherReading & { place: WeatherPlace; updatedAt: number };

const STORAGE_KEY = "prysm-weather-place-v2";
const LEGACY_KEY = "prysm-weather-location";
const REFRESH_MS = 5 * 60 * 1000;
const CACHE_FRESH_MS = 5 * 60 * 1000;

async function reverseArea(latitude: number, longitude: number): Promise<{ area?: string; city?: string; state?: string }> {
  try {
    const params = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude), localityLanguage: "en" });
    const response = await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?" + params.toString(), { cache: "no-store" });
    if (response.ok) {
      const data = await response.json() as { locality?: string; city?: string; principalSubdivision?: string };
      const area = data.locality?.trim() || undefined;
      const city = data.city?.trim() || undefined;
      if (area || city) return { area, city, state: data.principalSubdivision?.trim() || undefined };
    }
  } catch { /* fall through */ }
  try {
    const params = new URLSearchParams({ lat: String(latitude), lon: String(longitude), limit: "1", lang: "en" });
    const response = await fetch("https://photon.komoot.io/reverse?" + params.toString(), { cache: "no-store" });
    if (response.ok) {
      const data = await response.json() as { features?: unknown };
      const match = photonSuggestions(data.features)[0];
      if (match) return { area: match.area, city: match.city, state: match.state };
    }
  } catch { /* caller keeps fallback */ }
  return {};
}

async function searchPlaces(query: string, signal: AbortSignal): Promise<PlaceSuggestion[]> {
  try {
    const params = new URLSearchParams({ q: query, limit: "10", lang: "en" });
    const response = await fetch("https://photon.komoot.io/api/?" + params.toString(), { cache: "no-store", signal });
    if (response.ok) {
      const data = await response.json() as { features?: unknown };
      const found = photonSuggestions(data.features);
      if (found.length) return found;
    }
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
  }
  const params = new URLSearchParams({ name: query, count: "10", language: "en", format: "json" });
  const response = await fetch("https://geocoding-api.open-meteo.com/v1/search?" + params.toString(), { cache: "no-store", signal });
  if (!response.ok) throw new Error("Location search unavailable");
  const data = await response.json() as { results?: unknown };
  return openMeteoSuggestions(data.results);
}

export function WeatherHeader() {
  const [weather, setWeather] = useState<WeatherState | null>(null);
  const [place, setPlace] = useState<WeatherPlace | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [highlight, setHighlight] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const placeRef = useRef<WeatherPlace | null>(null);
  placeRef.current = place;

  const loadWeather = useCallback(async (next: WeatherPlace, force = false) => {
    setPlace(next);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* optional */ }
    const cacheKey = "weather:" + next.latitude.toFixed(4) + "," + next.longitude.toFixed(4);
    const hit = force ? null : readCache<WeatherState>(cacheKey, CACHE_FRESH_MS);
    if (hit) {
      const merged = { ...hit.value, place: next };
      setWeather(merged);
      if (hit.fresh) return;
    }
    setBusy(true);
    try {
      const params = new URLSearchParams({ latitude: String(next.latitude), longitude: String(next.longitude) });
      const response = await fetch("/api/weather?" + params.toString(), { cache: "no-store" });
      if (!response.ok) throw new Error("Weather service unavailable");
      const data = await response.json() as Partial<WeatherReading>;
      if (typeof data.temperature !== "number" || !Number.isFinite(data.temperature)) throw new Error("Temperature unavailable");
      const state: WeatherState = {
        temperature: data.temperature,
        feelsLike: data.feelsLike ?? null, humidity: data.humidity ?? null,
        windKmh: data.windKmh ?? null, condition: data.condition ?? "Current conditions",
        high: data.high ?? null, low: data.low ?? null, hourly: data.hourly ?? [],
        source: data.source ?? "Open-Meteo", observedAt: data.observedAt ?? null,
        timezone: data.timezone ?? null, isModel: data.isModel ?? true,
        station: data.station, distanceKm: data.distanceKm,
        place: next, updatedAt: Date.now(),
      };
      setWeather(state);
      writeCache(cacheKey, state);
      setMessage("");
    } catch {
      if (!hit) setMessage("Weather unavailable. Try again.");
    } finally { setBusy(false); }
  }, []);

  const requestMyLocation = useCallback((quiet = false) => {
    if (!("geolocation" in navigator)) {
      if (!quiet) { setMessage("Location is not supported here. Search your area instead."); setOpen(true); }
      return;
    }
    setBusy(true);
    if (!quiet) setMessage("");
    navigator.geolocation.getCurrentPosition(
      position => {
        const { latitude, longitude, accuracy } = position.coords;
        if (isCoarseFix(accuracy)) {
          setBusy(false);
          setMessage("Device location looks approximate on this network, so it may name the wrong city. Search your area instead.");
          setOpen(true);
          return;
        }
        void (async () => {
          let found = await reverseArea(latitude, longitude);
          if (!found.city && !found.area) found = await reverseArea(latitude, longitude);
          const city = found.city ?? found.area;
          if (!city) {
            setBusy(false);
            setMessage("Found your position, but not its area name. Search your area once and it will stick.");
            setOpen(true);
            return;
          }
          await loadWeather({
            version: 2, source: "gps", name: found.area ?? city, area: found.area,
            city, state: found.state, latitude, longitude, savedAt: Date.now(),
          }, true);
          setOpen(false);
        })();
      },
      error => {
        setBusy(false);
        if (!quiet) {
          setMessage(error.code === 1
            ? "Location access is off. Allow it in browser settings, or search your area."
            : "Location is unavailable. Search your area instead.");
          setOpen(true);
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60_000 },
    );
  }, [loadWeather]);

  // A manually chosen place always wins. GPS refreshes only when the saved
  // place came from GPS, or when permission is already granted and nothing
  // is saved. Legacy entries (no source, e.g. a stale wrong city) are dropped.
  useEffect(() => {
    let saved: WeatherPlace | null = null;
    try {
      window.localStorage.removeItem(LEGACY_KEY);
      saved = parseSavedPlace(window.localStorage.getItem(STORAGE_KEY));
      if (!saved) window.localStorage.removeItem(STORAGE_KEY);
    } catch { /* storage optional */ }
    if (saved) {
      void loadWeather(saved);
      if (!saved.area) {
        void reverseArea(saved.latitude, saved.longitude).then(found => {
          if (!found.area && !found.city) return;
          const enriched: WeatherPlace = {
            ...saved, area: found.area ?? saved.area,
            city: found.city ?? saved.city, state: found.state ?? saved.state,
            name: found.area ?? saved.name,
          };
          if (enriched.area !== saved.area || enriched.city !== saved.city) void loadWeather(enriched, true);
        }).catch(() => { /* keep saved label */ });
      }
      if (saved.source === "gps") {
        navigator.permissions?.query({ name: "geolocation" as PermissionName })
          .then(status => { if (status.state === "granted") requestMyLocation(true); })
          .catch(() => { /* keep saved GPS place */ });
      }
      return;
    }
    navigator.permissions?.query({ name: "geolocation" as PermissionName })
      .then(status => { if (status.state === "granted") requestMyLocation(true); })
      .catch(() => { /* wait for the user to choose */ });
  }, [loadWeather, requestMyLocation]);

  useEffect(() => {
    const refresh = () => { if (placeRef.current) void loadWeather(placeRef.current, true); };
    const timer = window.setInterval(refresh, REFRESH_MS);
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadWeather]);

  useEffect(() => {
    const search = query.trim();
    if (!open || search.length < 2) { setSuggestions([]); setSearching(false); return; }
    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchPlaces(search, controller.signal)
        .then(found => { setSuggestions(found); setHighlight(0); setMessage(found.length ? "" : "No matching place. Try area + city, like Malviya Nagar Jaipur."); })
        .catch(error => { if ((error as Error)?.name !== "AbortError") setMessage("Place search unavailable. Try again."); })
        .finally(() => { if (!controller.signal.aborted) setSearching(false); });
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, open]);

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);

  const choose = (suggestion: PlaceSuggestion) => {
    setQuery(""); setSuggestions([]); setOpen(false); setMessage("");
    void loadWeather(suggestionToPlace(suggestion), true);
  };

  const label = placeLabel(place);
  return (
    <div className="weather-header" ref={panelRef}>
      <button type="button" className="weather-summary" aria-live="polite" aria-expanded={open}
        aria-label={place ? `Weather in ${label}. Change location` : "Set weather location"}
        onClick={() => { setOpen(value => !value); setMessage(""); }}>
        <strong>{weather ? `${Math.round(weather.temperature)}°C` : busy ? "…" : "—°"}</strong>
        <span title={label}>{label}</span>
      </button>
      <button className="weather-search-trigger" type="button" onClick={() => { setOpen(value => !value); setMessage(""); }}
        aria-label={open ? "Close weather location" : "Change weather location"} aria-expanded={open}>
        {open ? <X size={15}/> : <Search size={15}/>}
      </button>
      {open && <div className="weather-popover">
        <div className="weather-popover-title">
          <b>{place ? label : "Where are you?"}</b>
          <small>{place?.source === "manual" ? "Saved place" : place ? "Device location" : "Search your area, or use device location"}</small>
        </div>
        {weather && place && <div className="weather-detail">
          <div className="weather-detail-main">
            <strong>{Math.round(weather.temperature)}°C</strong>
            <span>{weather.condition}{weather.feelsLike !== null ? ` · Feels ${Math.round(weather.feelsLike)}°` : ""}</span>
          </div>
          <div className="weather-detail-grid">
            {weather.high !== null && weather.low !== null && <span>High {Math.round(weather.high)}° · Low {Math.round(weather.low)}°</span>}
            {weather.humidity !== null && <span>Humidity {Math.round(weather.humidity)}%</span>}
            {weather.windKmh !== null && <span>Wind {Math.round(weather.windKmh)} km/h</span>}
          </div>
          {weather.hourly.length > 0 && <div className="weather-hourly" aria-label="Next hours">
            {weather.hourly.map(hour => (
              <span key={hour.time}><small>{hour.time.slice(11, 16)}</small><b>{Math.round(hour.temperature)}°</b></span>
            ))}
          </div>}
          <small className="weather-updated">
            {weather.source} · Updated {new Date(weather.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          </small>
        </div>}
        <form className="weather-city-form" onSubmit={event => { event.preventDefault(); const pick = suggestions[highlight] ?? suggestions[0]; if (pick) choose(pick); }}>
          <label htmlFor="prysm-weather-place">Search area or city</label>
          <div><Search size={14}/><input ref={inputRef} id="prysm-weather-place" value={query} autoComplete="off"
            onChange={event => setQuery(event.target.value)} placeholder="Malviya Nagar, Jaipur" maxLength={80}
            role="combobox" aria-expanded={suggestions.length > 0} aria-controls="prysm-weather-suggestions"
            onKeyDown={event => {
              if (event.key === "ArrowDown") { event.preventDefault(); setHighlight(value => Math.min(value + 1, suggestions.length - 1)); }
              if (event.key === "ArrowUp") { event.preventDefault(); setHighlight(value => Math.max(value - 1, 0)); }
              if (event.key === "Escape") setOpen(false);
            }}/></div>
        </form>
        {searching && <p className="weather-message">Finding places…</p>}
        {suggestions.length > 0 && <div className="weather-suggestions" id="prysm-weather-suggestions" role="listbox">
          {suggestions.map((suggestion, index) => (
            <button type="button" key={suggestion.id} role="option" aria-selected={index === highlight}
              className={index === highlight ? "is-highlight" : ""}
              onMouseEnter={() => setHighlight(index)} onClick={() => choose(suggestion)}>
              <MapPin size={14}/>
              <span><b>{suggestion.name}</b><small>{suggestionDetail(suggestion)}</small></span>
            </button>
          ))}
        </div>}
        <div className="weather-actions">
          <button type="button" className="weather-location-action" onClick={() => requestMyLocation()} disabled={busy}>
            <LocateFixed size={13}/> Use my location
          </button>
          {place && <button type="button" className="weather-location-action" onClick={() => void loadWeather(place, true)} disabled={busy}>
            <RefreshCw size={13}/> Refresh
          </button>}
        </div>
        {message && <p className="weather-message" role="status">{message}</p>}
      </div>}
    </div>
  );
}
