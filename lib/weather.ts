export type WeatherHour = { time: string; temperature: number; condition: string };
export type WeatherReading = {
  temperature: number;
  feelsLike: number | null;
  humidity: number | null;
  windKmh: number | null;
  condition: string;
  high: number | null;
  low: number | null;
  hourly: WeatherHour[];
  source: string;
  observedAt: string | null;
  timezone: string | null;
  isModel: boolean;
  station?: string;
  distanceKm?: number;
};

export function weatherCondition(code: unknown): string {
  switch (code) {
    case 0: return "Clear";
    case 1: return "Mostly clear";
    case 2: return "Partly cloudy";
    case 3: return "Cloudy";
    case 45: case 48: return "Fog";
    case 51: case 53: case 55: return "Drizzle";
    case 56: case 57: return "Freezing drizzle";
    case 61: return "Light rain";
    case 63: return "Rain";
    case 65: return "Heavy rain";
    case 66: case 67: return "Freezing rain";
    case 71: return "Light snow";
    case 73: return "Snow";
    case 75: return "Heavy snow";
    case 77: return "Snow grains";
    case 80: return "Light showers";
    case 81: return "Showers";
    case 82: return "Heavy showers";
    case 85: case 86: return "Snow showers";
    case 95: return "Thunderstorm";
    case 96: case 99: return "Thunderstorm, hail";
    default: return "Current conditions";
  }
}

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

type OpenMeteoPayload = {
  timezone?: string;
  current?: Record<string, unknown>;
  hourly?: { time?: unknown; temperature_2m?: unknown; weather_code?: unknown };
  daily?: { temperature_2m_max?: unknown; temperature_2m_min?: unknown };
};

export function parseOpenMeteo(payload: unknown): WeatherReading {
  const data = (payload ?? {}) as OpenMeteoPayload;
  const current = data.current ?? {};
  const temperature = num(current.temperature_2m);
  if (temperature === null) throw new Error("Temperature unavailable");
  const observedAt = typeof current.time === "string" ? current.time : null;

  const times = Array.isArray(data.hourly?.time) ? data.hourly.time : [];
  const temps = Array.isArray(data.hourly?.temperature_2m) ? data.hourly.temperature_2m : [];
  const codes = Array.isArray(data.hourly?.weather_code) ? data.hourly.weather_code : [];
  // Next five hours from the current observation hour onward.
  let start = observedAt ? times.findIndex((time) => typeof time === "string" && time >= observedAt.slice(0, 13)) : 0;
  if (start < 0) start = Math.max(0, times.length - 5);
  const hourly: WeatherHour[] = [];
  for (let i = start; i < times.length && hourly.length < 5; i += 1) {
    const temp = num(temps[i]);
    if (typeof times[i] !== "string" || temp === null) continue;
    hourly.push({ time: times[i] as string, temperature: temp, condition: weatherCondition(codes[i]) });
  }

  const highs = Array.isArray(data.daily?.temperature_2m_max) ? data.daily.temperature_2m_max : [];
  const lows = Array.isArray(data.daily?.temperature_2m_min) ? data.daily.temperature_2m_min : [];
  return {
    temperature,
    feelsLike: num(current.apparent_temperature),
    humidity: num(current.relative_humidity_2m),
    windKmh: num(current.wind_speed_10m),
    condition: weatherCondition(current.weather_code),
    high: num(highs[0]),
    low: num(lows[0]),
    hourly,
    source: "Open-Meteo",
    observedAt,
    timezone: typeof data.timezone === "string" ? data.timezone : null,
    isModel: true,
  };
}
