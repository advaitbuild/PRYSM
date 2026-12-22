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
  aqi?: number | null;
  pm25?: number | null;
  pm10?: number | null;
};

export type AirQuality = { aqi: number | null; pm25: number | null; pm10: number | null };

/** US AQI scale (labelled as such in the UI). */
export function aqiCategory(aqi: number | null | undefined): { label: string; tone: string } | null {
  if (typeof aqi !== "number" || !Number.isFinite(aqi)) return null;
  if (aqi <= 50) return { label: "Good", tone: "good" };
  if (aqi <= 100) return { label: "Moderate", tone: "moderate" };
  if (aqi <= 150) return { label: "Unhealthy for sensitive groups", tone: "sensitive" };
  if (aqi <= 200) return { label: "Unhealthy", tone: "unhealthy" };
  if (aqi <= 300) return { label: "Very unhealthy", tone: "very-unhealthy" };
  return { label: "Hazardous", tone: "hazardous" };
}

export function parseAirQuality(payload: unknown): AirQuality {
  const current = ((payload ?? {}) as { current?: Record<string, unknown> }).current ?? {};
  return { aqi: num(current.us_aqi), pm25: num(current.pm2_5), pm10: num(current.pm10) };
}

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

/** Median of the finite values, or null when there are none. */
export function median(values: Array<number | null | undefined>): number | null {
  const sorted = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export type StationObservation = {
  temperature: number;
  observedAt: string;
  station: string;
  distanceKm: number;
  ageMinutes: number;
};

/** How much a live station observation should anchor the model ensemble.
 *  A fresh, nearby station is ground truth (Apple Weather assimilates the
 *  same stations); a distant or stale one must not drag the reading, which
 *  is what made the old airport-primary weather wrong. */
export function stationWeight(distanceKm: number, ageMinutes: number): number {
  if (distanceKm <= 15 && ageMinutes <= 45) return 0.65;
  if (distanceKm <= 30 && ageMinutes <= 60) return 0.5;
  if (distanceKm <= 50 && ageMinutes <= 90) return 0.3;
  return 0;
}

/** Blend several model readings into one ensemble reading, anchored to a
 *  fresh nearby station observation when one exists. A single model
 *  (Open-Meteo best_match) ran ~2° warm in Jaipur on a hazy morning while
 *  ICON/ECMWF/UKMO/MeteoFrance and the airport station all agreed with
 *  Apple Weather, so the median ensemble + station anchor is the reading. */
export function blendWeather(readings: WeatherReading[], station?: StationObservation | null): WeatherReading {
  if (!readings.length) throw new Error("No model readings");
  const base = readings[0];
  const ensembleTemp = median(readings.map(r => r.temperature)) as number;
  const weight = station ? stationWeight(station.distanceKm, station.ageMinutes) : 0;
  const temperature = station && weight > 0
    ? weight * station.temperature + (1 - weight) * ensembleTemp
    : ensembleTemp;
  const hourly: WeatherHour[] = base.hourly.map((hour, i) => ({
    time: hour.time,
    temperature: median(readings.map(r => r.hourly[i]?.temperature)) ?? hour.temperature,
    condition: hour.condition,
  }));
  return {
    temperature: Math.round(temperature * 10) / 10,
    feelsLike: median(readings.map(r => r.feelsLike)),
    humidity: median(readings.map(r => r.humidity)),
    windKmh: median(readings.map(r => r.windKmh)),
    condition: base.condition,
    high: median(readings.map(r => r.high)),
    low: median(readings.map(r => r.low)),
    hourly,
    source: station && weight > 0 ? "Live station + models" : "Model ensemble",
    observedAt: station && weight > 0 ? station.observedAt : base.observedAt,
    timezone: base.timezone,
    isModel: !(station && weight > 0),
    station: station && weight > 0 ? station.station : undefined,
    distanceKm: station && weight > 0 ? station.distanceKm : undefined,
  };
}
