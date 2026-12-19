"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CloudSun, MapPin, RefreshCw, Search } from "lucide-react";

type WeatherLocation = { name: string; latitude: number; longitude: number };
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
const REFRESH_MS = 15 * 60 * 1000;

export function WeatherHeader() {
  const [weather, setWeather] = useState<WeatherState | null>(null);
  const [open, setOpen] = useState(false);
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [needsLocation, setNeedsLocation] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const loadWeather = useCallback(async (location: WeatherLocation) => {
    setBusy(true);
    setMessage("");
    try {
      const params = new URLSearchParams({
        latitude: String(location.latitude),
        longitude: String(location.longitude),
      });
      const response = await fetch("/api/weather?" + params.toString(), { cache: "no-store" });
      if (!response.ok) throw new Error("Weather service unavailable");
      const data = await response.json() as {
        temperature?: number;
        source?: string;
        observedAt?: string | null;
        station?: string;
        distanceKm?: number;
        isModel?: boolean;
      };
      if (typeof data.temperature !== "number" || !Number.isFinite(data.temperature)) {
        throw new Error("Temperature unavailable");
      }
      const next: WeatherState = {
        temperature: data.temperature,
        location,
        updatedAt: Date.now(),
        source: data.source ?? "Weather source",
        observedAt: data.observedAt ?? null,
        station: data.station,
        distanceKm: data.distanceKm,
        isModel: Boolean(data.isModel),
      };
      setWeather(next);
      setNeedsLocation(false);
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(location)); } catch { /* Weather still works when storage is unavailable. */ }
    } catch {
      setMessage("Weather unavailable. Try again.");
    } finally {
      setBusy(false);
    }
  }, []);

  const findCity = useCallback(async () => {
    const search = city.trim();
    if (!search) return;
    setBusy(true);
    setMessage("");
    try {
      const params = new URLSearchParams({ name: search, count: "5", language: "en", format: "json" });
      const response = await fetch("https://geocoding-api.open-meteo.com/v1/search?" + params.toString(), { cache: "no-store" });
      if (!response.ok) throw new Error("Location search unavailable");
      const data = await response.json() as { results?: Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number }> };
      const match = data.results?.[0];
      if (!match) {
        setMessage("No matching city found. Check the spelling or try a nearby town.");
        setBusy(false);
        return;
      }
      const location = {
        name: [match.name, match.admin1, match.country].filter(Boolean).join(", "),
        latitude: match.latitude,
        longitude: match.longitude,
      };
      await loadWeather(location);
      setCity("");
    } catch {
      setMessage("Could not find that city. Try again.");
      setBusy(false);
    }
  }, [city, loadWeather]);

  useEffect(() => {
    let active = true;
    const refresh = (location: WeatherLocation) => {
      if (active) void loadWeather(location);
    };
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      let parsed = saved ? JSON.parse(saved) as WeatherLocation : null;
      if (parsed && (typeof parsed.name !== "string" || !Number.isFinite(parsed.latitude) || !Number.isFinite(parsed.longitude))) {
        window.localStorage.removeItem(STORAGE_KEY);
        parsed = null;
      }
      if (parsed) {
        // Reuse the last selected location silently. Geolocation permission is
        // requested only after the user presses "Detect my location".
        refresh(parsed);
      } else {
        setNeedsLocation(true);
      }
    } catch {
      setNeedsLocation(true);
    }
    return () => { active = false; };
  }, [loadWeather]);

  useEffect(() => {
    if (!weather) return;
    const timer = window.setInterval(() => { void loadWeather(weather.location); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [weather, loadWeather]);

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const requestLocation = () => {
    if (!("geolocation" in navigator)) {
      setNeedsLocation(true);
      setMessage("Location detection is not supported. Search for a city instead.");
      setOpen(true);
      return;
    }
    setBusy(true);
    setMessage("");
    navigator.geolocation.getCurrentPosition(
      position => {
        const location = { name: "Current location", latitude: position.coords.latitude, longitude: position.coords.longitude };
        setNeedsLocation(false);
        void loadWeather(location);
      },
      error => {
        setBusy(false);
        setNeedsLocation(true);
        const explanation = error.code === 1
          ? "Location access was blocked. Allow it in your browser's site settings, then try again or search for a city."
          : error.code === 3
            ? "Location detection timed out. Try again or search for a city."
            : "Your location is unavailable right now. Try again or search for a city.";
        setMessage(explanation);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  return (
    <div className="weather-header" ref={panelRef}>
      <button className="weather-trigger" type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-label={weather ? `Current temperature ${Math.round(weather.temperature)} degrees Celsius in ${weather.location.name}` : "Set weather location"}>
        <CloudSun size={16} />
        <strong>{weather ? `${Math.round(weather.temperature)}°C` : busy ? "…" : "—°"}</strong>
        <span>{weather?.location.name === "Current location" ? "Local" : weather?.location.name.split(",")[0] ?? "Weather"}</span>
      </button>
      {open && <div className="weather-popover">
        <div className="weather-popover-head">
          <div><span className="eyebrow">LOCAL TEMPERATURE</span><b>{weather ? `${weather.temperature.toFixed(1)}°C` : "Location needed"}</b><small>{weather?.location.name ?? "Choose your location to see the temperature."}</small></div>
          <button type="button" className="weather-icon-button" onClick={() => weather ? void loadWeather(weather.location) : requestLocation()} aria-label="Refresh weather" disabled={busy}><RefreshCw size={14}/></button>
        </div>
        {weather && <div className="weather-source-note">
          <span>{weather.station ? `Airport station: ${weather.station}` : weather.source}</span>
          {weather.distanceKm !== undefined && <span>{weather.distanceKm.toFixed(1)} km away</span>}
          {weather.observedAt && <span>Observed {new Date(weather.observedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span>}
          {weather.isModel && <span>Model estimate, not a station observation</span>}
        </div>}
        <form className="weather-city-form" onSubmit={event => { event.preventDefault(); void findCity(); }}>
          <label htmlFor="prysm-weather-city">Use a city instead</label>
          <div><Search size={14}/><input id="prysm-weather-city" value={city} onChange={event => setCity(event.target.value)} placeholder="Search city or town" maxLength={80}/><button type="submit" disabled={busy || !city.trim()}>Set</button></div>
        </form>
        {needsLocation && <button type="button" className="weather-location-action" onClick={requestLocation} disabled={busy}><MapPin size={13}/> {busy ? "Detecting location…" : "Detect my location"}</button>}
        {message && <p className="weather-message" role="status">{message}</p>}
        <small className="weather-attribution">{weather?.station ? "NOAA Aviation Weather Center" : "Weather by Open-Meteo"}</small>
      </div>}
    </div>
  );
}
