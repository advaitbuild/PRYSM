import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_STATION_DISTANCE_KM = 60;
const MAX_OBSERVATION_AGE_MS = 3 * 60 * 60 * 1000;

type ImdAwsRow = {
  STATION?: string;
  CALL_SIGN?: string;
  CURR_TEMP?: string | number;
  DATE?: string;
  TIME?: string;
  Latitude?: string | number;
  Longitude?: string | number;
};

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseImdObservation(date?: string, time?: string) {
  if (!date || !time) return null;
  const value = new Date(`${date.trim()}T${time.trim()}+05:30`);
  return Number.isNaN(value.getTime()) ? null : value;
}

async function getImdStation(latitude: number, longitude: number) {
  const token = process.env.IMD_API_TOKEN;
  if (!token) return null;

  const response = await fetch("https://api.imd.gov.in/api/v1/aws_data", {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) return null;

  const payload: unknown = await response.json();
  const rows = Array.isArray(payload)
    ? payload as ImdAwsRow[]
    : payload && typeof payload === "object" && Array.isArray((payload as { data?: unknown }).data)
      ? (payload as { data: ImdAwsRow[] }).data
      : [];

  const now = Date.now();
  const candidates = rows.flatMap(row => {
    const stationLat = Number(row.Latitude);
    const stationLon = Number(row.Longitude);
    const temperature = Number(row.CURR_TEMP);
    const observedAt = parseImdObservation(row.DATE, row.TIME);
    if (!Number.isFinite(stationLat) || !Number.isFinite(stationLon)
      || !Number.isFinite(temperature) || !observedAt) return [];
    const age = now - observedAt.getTime();
    if (age < -5 * 60 * 1000 || age > MAX_OBSERVATION_AGE_MS) return [];
    const distance = distanceKm(latitude, longitude, stationLat, stationLon);
    if (distance > MAX_STATION_DISTANCE_KM) return [];
    return [{ row, temperature, observedAt, distance }];
  }).sort((a, b) => a.distance - b.distance);

  const nearest = candidates[0];
  if (!nearest) return null;
  return {
    temperature: nearest.temperature,
    source: "IMD AWS observation",
    observedAt: nearest.observedAt.toISOString(),
    station: nearest.row.STATION || nearest.row.CALL_SIGN || "Nearest IMD AWS station",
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
  const latitude = Number(request.nextUrl.searchParams.get("latitude"));
  const longitude = Number(request.nextUrl.searchParams.get("longitude"));
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return NextResponse.json({ error: "Valid coordinates are required." }, { status: 400 });
  }

  try {
    const imd = await getImdStation(latitude, longitude).catch(() => null);
    if (imd) return NextResponse.json(imd, { headers: { "Cache-Control": "private, no-store" } });

    const fallback = await getOpenMeteo(latitude, longitude);
    return NextResponse.json(fallback, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Weather is temporarily unavailable." }, { status: 503 });
  }
}
