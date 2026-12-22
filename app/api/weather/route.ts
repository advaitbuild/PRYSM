import { NextRequest, NextResponse } from "next/server";
import { requireConfirmedUser, rateLimited } from "@/lib/security/api-guard";
import { blendWeather, parseAirQuality, parseOpenMeteo, type AirQuality, type StationObservation, type WeatherReading } from "@/lib/weather";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Emergency fallback only: a nearby, fresh airport observation. The old
// primary (100 km / 2 h) served stale readings as current weather.
const MAX_STATION_DISTANCE_KM = 50;
const MAX_OBSERVATION_AGE_MS = 90 * 60 * 1000;

type MetarRow = {
  icaoId?: string; name?: string; temp?: number; obsTime?: number;
  lat?: number; lon?: number;
};

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Models that track Jaipur/India mornings well. best_match alone ran ~2°
// warm there; GFS/JMA run warm and GEM cold/clear, so the ensemble median
// of these four is the model reading, anchored to a fresh station below.
const MODELS = ["icon_seamless", "ecmwf_ifs025", "ukmo_seamless", "meteofrance_seamless"];

async function getOpenMeteo(latitude: number, longitude: number, model: string): Promise<WeatherReading> {
  const params = new URLSearchParams({
    models: model,
    latitude: String(latitude),
    longitude: String(longitude),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
    hourly: "temperature_2m,weather_code",
    daily: "temperature_2m_max,temperature_2m_min",
    forecast_days: "2",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
    timezone: "auto",
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error("Weather provider unavailable");
  return parseOpenMeteo(await response.json());
}

async function getAirQuality(latitude: number, longitude: number): Promise<AirQuality> {
  const params = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude),
    current: "us_aqi,pm2_5,pm10", timezone: "auto",
  });
  const response = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${params}`, {
    cache: "no-store", signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error("Air quality unavailable");
  return parseAirQuality(await response.json());
}

async function getNearestMetar(latitude: number, longitude: number): Promise<StationObservation | null> {
  const bbox = [
    Math.max(-90, latitude - 1), Math.max(-180, longitude - 1),
    Math.min(90, latitude + 1), Math.min(180, longitude + 1),
  ].join(",");
  const params = new URLSearchParams({ bbox, hours: "2", format: "json" });
  const response = await fetch(`https://aviationweather.gov/api/data/metar?${params}`, {
    headers: { Accept: "application/json", "User-Agent": "PRYSM/1.0" },
    cache: "no-store",
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) return null;
  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) return null;
  const now = Date.now();
  const candidates = (payload as MetarRow[]).flatMap((row) => {
    if (typeof row.temp !== "number" || !Number.isFinite(row.temp)
      || typeof row.lat !== "number" || typeof row.lon !== "number"
      || typeof row.obsTime !== "number") return [];
    const observedAt = row.obsTime * 1000;
    const age = now - observedAt;
    if (age < -5 * 60 * 1000 || age > MAX_OBSERVATION_AGE_MS) return [];
    const distance = distanceKm(latitude, longitude, row.lat, row.lon);
    if (distance > MAX_STATION_DISTANCE_KM) return [];
    return [{ row, observedAt, distance }];
  }).sort((a, b) => a.distance - b.distance);
  const nearest = candidates[0];
  if (!nearest) return null;
  return {
    temperature: nearest.row.temp as number,
    observedAt: new Date(nearest.observedAt).toISOString(),
    station: nearest.row.name || nearest.row.icaoId || "Airport weather station",
    distanceKm: Math.round(nearest.distance * 10) / 10,
    ageMinutes: Math.max(0, Math.round((now - nearest.observedAt) / 60000)),
  };
}

export async function GET(request: NextRequest) {
  const user = await requireConfirmedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limited = rateLimited(user.id, "weather", 60);
  if (limited) return limited;
  const rawLatitude = request.nextUrl.searchParams.get("latitude");
  const rawLongitude = request.nextUrl.searchParams.get("longitude");
  const latitude = rawLatitude?.trim() ? Number(rawLatitude) : NaN;
  const longitude = rawLongitude?.trim() ? Number(rawLongitude) : NaN;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return NextResponse.json({ error: "Valid coordinates are required." }, { status: 400 });
  }
  const headers = { "Cache-Control": "private, no-store" };
  const air = getAirQuality(latitude, longitude).catch(() => null);
  const stationPromise = getNearestMetar(latitude, longitude).catch(() => null);
  const settled = await Promise.allSettled(MODELS.map(model => getOpenMeteo(latitude, longitude, model)));
  const readings = settled.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  const station = await stationPromise;
  if (readings.length) {
    return NextResponse.json({ ...blendWeather(readings, station), ...(await air) }, { headers });
  }
  if (station) {
    const fallback: WeatherReading = {
      temperature: station.temperature, feelsLike: null, humidity: null, windKmh: null,
      condition: "Airport observation", high: null, low: null, hourly: [],
      source: "Airport station (fallback)", observedAt: station.observedAt,
      timezone: null, isModel: false, station: station.station, distanceKm: station.distanceKm,
    };
    return NextResponse.json({ ...fallback, ...(await air) }, { headers });
  }
  return NextResponse.json({ error: "Weather is temporarily unavailable." }, { status: 503 });
}
