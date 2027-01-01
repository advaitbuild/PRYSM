"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readCache, writeCache } from "@/lib/swr-cache";
import {
  gpsPlace, isCoarseFix, openMeteoSuggestions, parseSavedPlace,
  fallbackPlace, photonSuggestions, placeLabel, shortPlaceLabel, suggestionDetail, suggestionToPlace,
  type PlaceSuggestion, type WeatherPlace,
} from "@/lib/weather-location";
import { aqiCategory } from "@/lib/weather";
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
    const response = await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?" + params.toString(), { cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (response.ok) {
      const data = await response.json() as {
        locality?: string; city?: string; principalSubdivision?: string;
        localityInfo?: { administrative?: Array<{ name?: string; adminLevel?: number }> };
      };
      const admin = data.localityInfo?.administrative ?? [];
      const area = data.locality?.trim()
        || admin.filter(entry => (entry.adminLevel ?? 0) >= 8).at(-1)?.name?.trim() || undefined;
      const city = data.city?.trim()
        || admin.find(entry => entry.adminLevel === 6)?.name?.trim() || undefined;
      if (area || city) return { area, city, state: data.principalSubdivision?.trim() || undefined };
    }
  } catch { /* fall through */ }
  try {
    const params = new URLSearchParams({ lat: String(latitude), lon: String(longitude), limit: "1", lang: "en" });
    const response = await fetch("https://photon.komoot.io/reverse?" + params.toString(), { cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (response.ok) {
      const data = await response.json() as { features?: unknown };
      const match = photonSuggestions(data.features)[0];
      if (match) return { area: match.area, city: match.city, state: match.state };
    }
  } catch { /* try the next source */ }
  try {
    const params = new URLSearchParams({
      lat: String(latitude), lon: String(longitude), format: "jsonv2", zoom: "14", addressdetails: "1",
    });
    const response = await fetch("https://nominatim.openstreetmap.org/reverse?" + params.toString(), { cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (response.ok) {
      const data = await response.json() as { address?: Record<string, string> };
      const address = data.address ?? {};
      const area = address.suburb || address.neighbourhood || address.quarter || address.village || address.hamlet || address.town || undefined;
      const city = address.city || address.county || address.state_district || undefined;
      if (area || city) return { area, city, state: address.state || undefined };
    }
  } catch { /* caller keeps fallback label */ }
  return {};
}

// Place names/coords barely change: cache per user on this device for
// 30 days (swr-cache is user-scoped and wiped on sign-out, so a location
// search never enters any shared cache). No in-app update path exists
// for place data, so expiry is the invalidation.
const PLACE_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

async function searchPlaces(query: string, signal: AbortSignal): Promise<PlaceSuggestion[]> {
  const cacheKey = "place-search:" + query.trim().toLowerCase().replace(/\s+/g, " ");
  const hit = readCache<PlaceSuggestion[]>(cacheKey, PLACE_CACHE_TTL_MS);
  if (hit?.fresh && hit.value.length) return hit.value;
  // "Malviya Nagar, Jaipur" must work: Photon prefers no comma, and the
  // Open-Meteo index knows the area name alone. Try variants, merge, dedupe.
  const variants = [...new Set([
    query, query.replace(/,/g, " ").replace(/\s+/g, " ").trim(),
    query.split(",")[0].trim(),
  ])].filter(Boolean);
  const merged: PlaceSuggestion[] = [];
  const seen = new Set<string>();
  const add = (found: PlaceSuggestion[]) => {
    for (const item of found) {
      const key = `${item.name}|${item.city}`.toLowerCase();
      if (!seen.has(key)) { seen.add(key); merged.push(item); }
    }
  };
  for (const variant of variants) {
    try {
      const params = new URLSearchParams({ q: variant, limit: "10", lang: "en" });
      const response = await fetch("https://photon.komoot.io/api/?" + params.toString(), { cache: "no-store", signal });
      if (response.ok) {
        const data = await response.json() as { features?: unknown };
        add(photonSuggestions(data.features));
        if (merged.length >= 5) { const out = merged.slice(0, 7); writeCache(cacheKey, out); return out; }
      }
    } catch (error) {
      if ((error as Error)?.name === "AbortError") throw error;
    }
  }
  for (const variant of variants) {
    try {
      const params = new URLSearchParams({ name: variant, count: "10", language: "en", format: "json" });
      const response = await fetch("https://geocoding-api.open-meteo.com/v1/search?" + params.toString(), { cache: "no-store", signal });
      if (response.ok) {
        const data = await response.json() as { results?: unknown };
        add(openMeteoSuggestions(data.results));
        if (merged.length) break;
      }
    } catch (error) {
      if ((error as Error)?.name === "AbortError") throw error;
    }
  }
  if (!merged.length) throw new Error("Location search unavailable");
  const out = merged.slice(0, 7);
  writeCache(cacheKey, out);
  return out;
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

  const loadWeather = useCallback(async (next: WeatherPlace, force = false, persist = true) => {
    setPlace(next);
    if (persist) { try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* optional */ } }
    const cacheKey = "weather3:" + next.latitude.toFixed(4) + "," + next.longitude.toFixed(4);
    const hit = force ? null : readCache<WeatherState>(cacheKey, CACHE_FRESH_MS);
    if (hit) {
      const merged = { ...hit.value, place: next };
      setWeather(merged);
      if (hit.fresh) return;
    }
    setBusy(true);
    try {
      const params = new URLSearchParams({ latitude: String(next.latitude), longitude: String(next.longitude) });
      const response = await fetch("/api/weather?" + params.toString(), { cache: "no-store", signal: AbortSignal.timeout(12000) });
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
        aqi: data.aqi ?? null, pm25: data.pm25 ?? null, pm10: data.pm10 ?? null,
        place: next, updatedAt: Date.now(),
      };
      setWeather(state);
      writeCache(cacheKey, state);
      setMessage("");
    } catch {
      if (!hit) setMessage("Weather unavailable. Try again.");
    } finally { setBusy(false); }
  }, []);

  // Background label enrichment: temperature already shows from coords;
  // swap in the real area/city when a reverse geocoder answers.
  const enrichLabel = useCallback((base: WeatherPlace) => {
    void reverseArea(base.latitude, base.longitude).then(found => {
      if (!found.area && !found.city) return;
      const current = placeRef.current;
      if (!current || current.latitude !== base.latitude || current.longitude !== base.longitude) return;
      if (current.source === "manual") return;
      const enriched = gpsPlace(base.latitude, base.longitude, found);
      setPlace(enriched);
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(enriched)); } catch { /* optional */ }
      setWeather(state => (state ? { ...state, place: enriched } : state));
    }).catch(() => { /* keep fallback label */ });
  }, []);

  const requestMyLocation = useCallback((quiet = false) => {
    // A manually searched place sticks: quiet GPS refresh on open must
    // never replace it (only an explicit "Use my location" tap can).
    if (quiet && placeRef.current?.source === "manual") return;
    if (!("geolocation" in navigator)) {
      if (!quiet) { setMessage("Location is not supported here. Search your area instead."); setOpen(true); }
      return;
    }
    setBusy(true);
    if (!quiet) setMessage("");
    navigator.geolocation.getCurrentPosition(
      position => {
        const { latitude, longitude, accuracy } = position.coords;
        const coarse = isCoarseFix(accuracy);
        if (coarse) {
          // Network/IP-grade fixes can land in a wrong city entirely
          // (Jaipur traced as Bangalore on an office network). A coarse
          // fix is never saved and never overwrites any existing place;
          // the current place (or a manual search) stays authoritative.
          setBusy(false);
          if (!quiet) {
            setMessage("Device location looks approximate, so it may be the wrong area. Search your area instead — it will stick.");
            setOpen(true);
          }
          return;
        }
        if (quiet && placeRef.current?.source === "manual") { setBusy(false); return; }
        // A precise fix replaces any stale auto (GPS) place, however far:
        // exact device coordinates beat a saved city-centre place too.
        // Coordinates are enough: show temperature now with the best label
        // available, resolve the area name in the background.
        const provisional = gpsPlace(latitude, longitude);
        void loadWeather(provisional, true).then(() => setOpen(false));
        enrichLabel(provisional);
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
  }, [loadWeather, enrichLabel]);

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
      if (saved.source === "gps") enrichLabel(saved);
      // Refresh from exact device coordinates on open when permission is
      // already granted — but a manually searched place always sticks.
      if (saved.source !== "manual") {
        navigator.permissions?.query({ name: "geolocation" as PermissionName })
          .then(status => { if (status.state === "granted") requestMyLocation(true); })
          .catch(() => { /* keep saved place */ });
      }
      return;
    }
    navigator.permissions?.query({ name: "geolocation" as PermissionName })
      .then(status => {
        if (status.state === "granted") requestMyLocation(true);
        else void loadWeather(fallbackPlace(), false, false);
      })
      .catch(() => { void loadWeather(fallbackPlace(), false, false); });
  }, [loadWeather, requestMyLocation, enrichLabel]);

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

  useEffect(() => { if (open && window.matchMedia("(min-width:761px)").matches) inputRef.current?.focus(); }, [open]);

  const choose = (suggestion: PlaceSuggestion) => {
    setQuery(""); setSuggestions([]); setOpen(false); setMessage("");
    void loadWeather(suggestionToPlace(suggestion), true);
  };

  const label = placeLabel(place);
  const aqi = aqiCategory(weather?.aqi);
  return (
    <div className={`weather-header ${weather ? "" : "is-empty"}`} ref={panelRef}>
      <button type="button" className="weather-summary" aria-live="polite" aria-expanded={open}
        aria-label={place ? `Weather in ${label}. Change location` : "Set weather location"}
        onClick={() => { setOpen(value => !value); setMessage(""); }}>
        <strong>{weather ? `${Math.round(weather.temperature)}°C` : busy ? "…" : "—°"}</strong>
        <span title={label}>{shortPlaceLabel(place)}</span>
        {weather?.aqi != null && aqi && (
          <em className={`weather-aqi-chip is-${aqi.tone}`} title={`US AQI ${Math.round(weather.aqi)} · ${aqi.label}`}>
            <i aria-hidden="true"/>AQI {Math.round(weather.aqi)}
          </em>
        )}
      </button>
      <button className="weather-search-trigger" type="button" onClick={() => { setOpen(value => !value); setMessage(""); }}
        aria-label={open ? "Close weather location" : "Change weather location"} aria-expanded={open}>
        {open ? <X size={16}/> : <Search size={16}/>}
      </button>
      {open && <div className="weather-popover">
        <div className="weather-popover-title">
          <b title={place ? label : undefined}>{place
            ? <><span className="weather-title-full">{label}</span><span className="weather-title-area">{place.area?.trim() || place.city}</span></>
            : "Where are you?"}</b>
          {place?.area?.trim() && place.area.trim().toLowerCase() !== place.city.trim().toLowerCase()
            && <small className="weather-title-city">{place.city}</small>}
          {!place && <small>Search your area, or use device location</small>}
        </div>
        {weather && place && <div className="weather-detail">
          <div className="weather-detail-main">
            <strong>{weather.temperature.toFixed(1)}°C</strong>
            <span className="weather-condition-full">{weather.condition}{weather.feelsLike !== null ? ` · Feels ${Math.round(weather.feelsLike)}°` : ""}</span>
            <span className="weather-condition-lines">{weather.condition}<br/>
              {weather.feelsLike !== null ? `Feels ${Math.round(weather.feelsLike)}°` : ""}
              {weather.feelsLike !== null && aqi ? " · " : ""}{aqi ? `${aqi.label} air` : ""}</span>
          </div>
          <div className="weather-arc" aria-hidden="true"/>
          {weather.high !== null && weather.low !== null && <div className="weather-detail-grid">
            <span className="weather-hl-full">High {Math.round(weather.high)}° · Low {Math.round(weather.low)}°</span>
            <span className="weather-hl-low">Low {Math.round(weather.low)}°</span>
            <span className="weather-hl-high">High {Math.round(weather.high)}°</span>
          </div>}
          {weather.aqi != null && aqi && <div className={`weather-aqi is-${aqi.tone}`}>
            <i aria-hidden="true"/>
            <span><b>AQI {Math.round(weather.aqi)}</b><span className="weather-aqi-label"> · {aqi.label}</span></span>
          </div>}
          {weather.hourly.length > 0 && <div className="weather-hourly" aria-label="Next hours">
            {weather.hourly.map(hour => (
              <span key={hour.time}><small>{hour.time.slice(11, 16)}</small><b>{Math.round(hour.temperature)}°</b></span>
            ))}
          </div>}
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
            <LocateFixed size={14}/> Use my location
          </button>
          {place && <button type="button" className="weather-location-action" onClick={() => void loadWeather(place, true)} disabled={busy}>
            <RefreshCw size={14}/> Refresh
          </button>}
          {weather && place && <small className="weather-updated">
            Updated {new Date(weather.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          </small>}
        </div>
        {message && <p className="weather-message" role="status">{message}</p>}
      </div>}
    </div>
  );
}
