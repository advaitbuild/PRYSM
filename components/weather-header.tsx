"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readCache, writeCache } from "@/lib/swr-cache";
import { MapPin, RefreshCw, Search, X } from "lucide-react";

type WeatherLocation = { name: string; latitude: number; longitude: number; area?: string; city?: string };
type WeatherState = {
  temperature: number;
  location: WeatherLocation;
  updatedAt: number;
  source: string;
  observedAt: string | null;
  station?: string;
  distanceKm?: number;
  isModel: boolean;
};

const STORAGE_KEY = "prysm-weather-location";

// Area (locality/suburb) + city for a point. BigDataCloud's free client
// endpoint knows neighbourhoods; Open-Meteo only knows the nearest town,
// so it is the fallback. Either failing leaves the caller's fallback.
async function reverseArea(latitude: number, longitude: number): Promise<{ area?: string; city?: string }> {
  try {
    const params = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude), localityLanguage: "en" });
    const response = await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?" + params.toString(), { cache: "no-store" });
    if (response.ok) {
      const data = await response.json() as { locality?: string; city?: string };
      const area = data.locality?.trim() || undefined;
      const city = data.city?.trim() || undefined;
      if (area || city) return { area, city };
    }
  } catch { /* fall through to Open-Meteo */ }
  try {
    const params = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude), language: "en", format: "json" });
    const response = await fetch("https://geocoding-api.open-meteo.com/v1/reverse?" + params.toString(), { cache: "no-store" });
    const data = await response.json() as { results?: Array<{ name?: string; admin2?: string; admin3?: string }> };
    const match = data.results?.[0];
    if (match) return { area: match.admin3 ?? match.admin2, city: match.name };
  } catch { /* caller keeps its fallback */ }
  return {};
}
const REFRESH_MS = 15 * 60 * 1000;

export function WeatherHeader() {
  const [weather, setWeather] = useState<WeatherState | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadWeather = useCallback(async (location: WeatherLocation) => {
    const cacheKey = "weather:" + location.latitude.toFixed(2) + "," + location.longitude.toFixed(2);
    const hit = readCache<WeatherState>(cacheKey, 5 * 60 * 1000);
    if (hit) {
      // A richer area/city (reverse-geocoded) wins over the cached label.
      const merged = { ...hit.value, location: { ...hit.value.location, ...location } };
      setWeather(merged);
      if (hit.fresh) {
        writeCache(cacheKey, merged);
        try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(location)); } catch { /* storage optional */ }
        return;
      }
    }
    setBusy(true);
    setMessage("");
    try {
      const params = new URLSearchParams({ latitude: String(location.latitude), longitude: String(location.longitude) });
      const response = await fetch("/api/weather?" + params.toString(), { cache: "no-store" });
      if (!response.ok) throw new Error("Weather service unavailable");
      const data = await response.json() as { temperature?: number; source?: string; observedAt?: string | null; station?: string; distanceKm?: number; isModel?: boolean };
      if (typeof data.temperature !== "number" || !Number.isFinite(data.temperature)) throw new Error("Temperature unavailable");
      const next: WeatherState = {
        temperature: data.temperature, location, updatedAt: Date.now(), source: data.source ?? "Weather source",
        observedAt: data.observedAt ?? null, station: data.station, distanceKm: data.distanceKm, isModel: Boolean(data.isModel),
      };
      setWeather(next);
      writeCache(cacheKey, next);
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(location)); } catch { /* Weather remains available without storage. */ }
    } catch {
      if (!hit) setMessage("Weather unavailable. Try again.");
    } finally { setBusy(false); }
  }, []);

  const findCity = useCallback(async () => {
    const search = city.trim();
    if (!search) return;
    setBusy(true); setMessage("");
    try {
      const params = new URLSearchParams({ name: search, count: "5", language: "en", format: "json" });
      const response = await fetch("https://geocoding-api.open-meteo.com/v1/search?" + params.toString(), { cache: "no-store" });
      if (!response.ok) throw new Error("Location search unavailable");
      const data = await response.json() as { results?: Array<{ name: string; admin1?: string; admin2?: string; country?: string; latitude: number; longitude: number }> };
      const match = data.results?.[0];
      if (!match) { setMessage("No matching city found. Try another name."); setBusy(false); return; }
      await loadWeather({ name: [match.name, match.admin2, match.admin1, match.country].filter(Boolean).join(", "), city: match.admin2 ?? match.name, area: match.name, latitude: match.latitude, longitude: match.longitude });
      setCity(""); setSearchOpen(false);
    } catch { setMessage("Could not find that city. Try again."); setBusy(false); }
  }, [city, loadWeather]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) as WeatherLocation : null;
      if (parsed && typeof parsed.name === "string" && Number.isFinite(parsed.latitude) && Number.isFinite(parsed.longitude)) {
        const saved: WeatherLocation = { ...parsed, city: parsed.city ?? parsed.name.split(",")[0]?.trim(), area: parsed.area };
        void loadWeather(saved);
        void reverseArea(saved.latitude, saved.longitude).then(found => {
          if (found.area && (found.area !== saved.area || (found.city && found.city !== saved.city))) {
            void loadWeather({ ...saved, area: found.area, city: found.city ?? saved.city });
          }
        });
      }
      else if (parsed) window.localStorage.removeItem(STORAGE_KEY);
    } catch { /* Ignore invalid saved location. */ }
  }, [loadWeather]);

  useEffect(() => {
    if (!weather) return;
    const timer = window.setInterval(() => { void loadWeather(weather.location); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [weather, loadWeather]);

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) setSearchOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  useEffect(() => { if (searchOpen) inputRef.current?.focus(); }, [searchOpen]);

  const requestLocation = () => {
    if (!("geolocation" in navigator)) { setMessage("Location detection is not supported. Search for a city instead."); setSearchOpen(true); return; }
    setBusy(true); setMessage("");
    navigator.geolocation.getCurrentPosition(
      position => {
        const latitude = position.coords.latitude, longitude = position.coords.longitude;
        void (async () => {
          const found = await reverseArea(latitude, longitude);
          void loadWeather({ name: found.city ?? "My Location", city: found.city ?? "Nearby", area: found.area, latitude, longitude });
        })();
        setSearchOpen(false);
      },
      error => {
        setBusy(false);
        setMessage(error.code === 1 ? "Allow location access in browser settings, or search for a city." : "Location is unavailable. Search for a city instead.");
        setSearchOpen(true);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const cityName = weather?.location.city ?? weather?.location.name.split(",")[0]?.trim() ?? "Set location";
  const areaName = weather?.location.area?.trim();
  const placeLabel = areaName && areaName !== cityName && areaName !== "Nearby" ? `${areaName}, ${cityName}` : cityName;

  return (
    <div className="weather-header" ref={panelRef}>
      <div className="weather-summary" aria-live="polite">
        <strong>{weather ? `${Math.round(weather.temperature)}°C` : busy ? "…" : "—°"}</strong>
        <span title={placeLabel}>{placeLabel}</span>
      </div>
      <button className="weather-search-trigger" type="button" onClick={() => { setSearchOpen(value => !value); setMessage(""); }} aria-label={searchOpen ? "Close weather location search" : "Search weather by city"} aria-expanded={searchOpen}>
        {searchOpen ? <X size={15}/> : <Search size={15}/>}
      </button>
      {searchOpen && <div className="weather-popover">
        <form className="weather-city-form" onSubmit={event => { event.preventDefault(); void findCity(); }}>
          <label htmlFor="prysm-weather-city">Search another city</label>
          <div><Search size={14}/><input ref={inputRef} id="prysm-weather-city" value={city} onChange={event => setCity(event.target.value)} placeholder="City or town" maxLength={80}/><button type="submit" disabled={busy || !city.trim()}>Set</button></div>
        </form>
        <button type="button" className="weather-location-action" onClick={requestLocation} disabled={busy}><MapPin size={13}/> {busy ? "Updating…" : "Use my location"}</button>
        {weather && <button type="button" className="weather-location-action" onClick={() => void loadWeather(weather.location)} disabled={busy}><RefreshCw size={13}/> Refresh current location</button>}
        {message && <p className="weather-message" role="status">{message}</p>}
      </div>}
    </div>
  );
}
