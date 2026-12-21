import { NextRequest, NextResponse } from "next/server";
import { requireConfirmedUser, rateLimited } from "@/lib/security/api-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_STATION_DISTANCE_KM = 100;
const MAX_OBSERVATION_AGE_MS = 2 * 60 * 60 * 1000;

type MetarRow = {
  icaoId?: string;
  name?: string;
  temp?: number;
  obsTime?: number;
  reportTime?: string;
  lat?: number;
  lon?: number;
};

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function getNearestMetar(latitude: number, longitude: number) {
  // A small regional bounding box keeps the worldwide station query lightweight.
  const latitudeSpan = 1.5;
  const longitudeSpan = 1.5;
  const bbox = [
    Math.max(-90, latitude - latitudeSpan),
    Math.max(-180, longitude - longitudeSpan),
    Math.min(90, latitude + latitudeSpan),
    Math.min(180, longitude + longitudeSpan),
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
  const candidates = (payload as MetarRow[]).flatMap(row => {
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
    temperature: nearest.row.temp,
    source: "NOAA Aviation Weather Center METAR",
    observedAt: new Date(nearest.observedAt).toISOString(),
    station: nearest.row.name || nearest.row.icaoId || "Airport weather station",
    distanceKm: Math.round(nearest.distance * 10) / 10,
    isModel: false,
  };
}

async function getOpenMeteo(latitude: number, longitude: number) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: "temperature_2m",
    temperature_unit: "celsius",
    timezone: "auto",
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error("Weather provider unavailable");
  const data = await response.json() as { current?: { temperature_2m?: number; time?: string } };
  const temperature = data.current?.temperature_2m;
  if (typeof temperature !== "number" || !Number.isFinite(temperature)) {
    throw new Error("Temperature unavailable");
  }
  return {
    temperature,
    source: "Open-Meteo model",
    observedAt: data.current?.time ?? null,
    isModel: true,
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

  try {
    const observation = await getNearestMetar(latitude, longitude).catch(() => null);
    if (observation) {
      return NextResponse.json(observation, { headers: { "Cache-Control": "private, no-store" } });
    }

    const fallback = await getOpenMeteo(latitude, longitude);
    return NextResponse.json(fallback, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Weather is temporarily unavailable." }, { status: 503 });
  }
}
