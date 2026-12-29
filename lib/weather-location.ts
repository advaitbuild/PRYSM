export type WeatherPlace = {
  version: 2;
  source: "manual" | "gps";
  name: string;
  area?: string;
  city: string;
  state?: string;
  country?: string;
  latitude: number;
  longitude: number;
  savedAt: number;
};

export type PlaceSuggestion = {
  id: string;
  name: string;
  area?: string;
  city: string;
  state?: string;
  country?: string;
  latitude: number;
  longitude: number;
};

const clean = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

/** Reverse geocoders sometimes name the civic body, not the city
 *  ("Jaipur Municipal Corporation") — show the city, one line. */
export function cityName(value: string | undefined): string | undefined {
  const cleaned = clean(value);
  if (!cleaned) return undefined;
  return cleaned.replace(/\s+(municipal corporation|nagar nigam|municipality)$/i, "").trim() || cleaned;
}

export function placeLabel(place: Pick<WeatherPlace, "area" | "city"> | null | undefined): string {
  if (!place) return "Set location";
  const area = clean(place.area);
  const city = cityName(place.city) ?? "Set location";
  return area && area.toLowerCase() !== city.toLowerCase() ? `${area}, ${city}` : city;
}

/** Compact pill label for narrow phone topbars: area if known, else city. */
export function shortPlaceLabel(place: Pick<WeatherPlace, "area" | "city"> | null | undefined): string {
  if (!place) return "Set location";
  return clean(place.area) ?? cityName(place.city) ?? "Set location";
}

const GENERIC_LABELS = ["my location", "current location", "current area", "set location"];
export function isGenericLabel(value: string | undefined): boolean {
  const cleaned = clean(value);
  return !cleaned || GENERIC_LABELS.includes(cleaned.toLowerCase());
}

// Last-resort label when every reverse-geocoder fails: nearest well-known
// city within ~120 km. Temperature never waits on a name.
const KNOWN_CITIES: Array<[string, string, number, number]> = [
  ["Jaipur", "Rajasthan", 26.9124, 75.7873], ["Delhi", "Delhi", 28.6139, 77.209],
  ["Gurgaon", "Haryana", 28.4595, 77.0266], ["Noida", "Uttar Pradesh", 28.5355, 77.391],
  ["Mumbai", "Maharashtra", 19.076, 72.8777], ["Pune", "Maharashtra", 18.5204, 73.8567],
  ["Bengaluru", "Karnataka", 12.9716, 77.5946], ["Hyderabad", "Telangana", 17.385, 78.4867],
  ["Chennai", "Tamil Nadu", 13.0827, 80.2707], ["Kolkata", "West Bengal", 22.5726, 88.3639],
  ["Ahmedabad", "Gujarat", 23.0225, 72.5714], ["Lucknow", "Uttar Pradesh", 26.8467, 80.9462],
  ["Chandigarh", "Chandigarh", 30.7333, 76.7794], ["Indore", "Madhya Pradesh", 22.7196, 75.8577],
  ["Udaipur", "Rajasthan", 24.5854, 73.7125], ["Jodhpur", "Rajasthan", 26.2389, 73.0243],
  ["Kota", "Rajasthan", 25.2138, 75.8648], ["Ajmer", "Rajasthan", 26.4499, 74.6399],
];

export function nearestKnownCity(latitude: number, longitude: number): { city: string; state: string } | null {
  let best: { city: string; state: string; km: number } | null = null;
  for (const [city, state, lat, lon] of KNOWN_CITIES) {
    const dLat = (latitude - lat) * 111;
    const dLon = (longitude - lon) * 111 * Math.cos((latitude * Math.PI) / 180);
    const km = Math.hypot(dLat, dLon);
    if (!best || km < best.km) best = { city, state, km };
  }
  return best && best.km <= 120 ? { city: best.city, state: best.state } : null;
}

/** A GPS place is usable the moment coordinates exist. The label is the
 *  best available now and is enriched in the background when a reverse
 *  geocoder answers; weather must never block on a name. */
export function gpsPlace(
  latitude: number, longitude: number,
  found: { area?: string; city?: string; state?: string } = {},
): WeatherPlace {
  const nearest = !found.city && !found.area ? nearestKnownCity(latitude, longitude) : null;
  const city = clean(found.city) ?? clean(found.area) ?? nearest?.city ?? "Current area";
  const area = clean(found.area);
  return {
    version: 2, source: "gps",
    name: area ?? city, area, city,
    state: clean(found.state) ?? nearest?.state,
    latitude, longitude, savedAt: Date.now(),
  };
}

export function suggestionDetail(place: PlaceSuggestion): string {
  const parts = [place.area, place.city, place.state, place.country]
    .map(clean)
    .filter((part): part is string => Boolean(part));
  return [...new Set(parts.filter(part => part.toLowerCase() !== place.name.toLowerCase()))].join(", ");
}

/** Only v2 places (explicitly chosen or GPS) are trusted. Legacy entries
 *  carried no source and could be a stale/wrong city, so they are dropped. */
export function parseSavedPlace(raw: string | null): WeatherPlace | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<WeatherPlace>;
    if (data.version !== 2) return null;
    if (data.source !== "manual" && data.source !== "gps") return null;
    const rawCity = clean(data.city);
    if (!rawCity) return null;
    // A generic label saved when reverse-geocoding failed must not stick as
    // the final name, but its coordinates are still valid: keep the place so
    // temperature shows immediately, and re-resolve the area in background.
    const generic = isGenericLabel(rawCity);
    const city = generic ? "Current area" : rawCity;
    const name = generic ? city : (clean(data.name) ?? city);
    if (!Number.isFinite(data.latitude) || !Number.isFinite(data.longitude)) return null;
    if (Math.abs(data.latitude as number) > 90 || Math.abs(data.longitude as number) > 180) return null;
    return {
      version: 2,
      source: data.source,
      name,
      area: generic ? undefined : clean(data.area),
      city,
      state: clean(data.state),
      country: clean(data.country),
      latitude: data.latitude as number,
      longitude: data.longitude as number,
      savedAt: Number.isFinite(data.savedAt) ? (data.savedAt as number) : 0,
    };
  } catch {
    return null;
  }
}

export function suggestionToPlace(suggestion: PlaceSuggestion): WeatherPlace {
  return {
    version: 2,
    source: "manual",
    name: suggestion.name,
    area: suggestion.area,
    city: suggestion.city,
    state: suggestion.state,
    country: suggestion.country,
    latitude: suggestion.latitude,
    longitude: suggestion.longitude,
    savedAt: Date.now(),
  };
}

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, unknown>;
};

/** Photon (OpenStreetMap) returns neighbourhood-level places with the
 *  city/state hierarchy, which is what makes area search feel Google-like. */
export function photonSuggestions(features: unknown): PlaceSuggestion[] {
  if (!Array.isArray(features)) return [];
  const seen = new Set<string>();
  const out: PlaceSuggestion[] = [];
  for (const feature of features as PhotonFeature[]) {
    const props = feature.properties ?? {};
    const coords = feature.geometry?.coordinates;
    const name = clean(props.name);
    if (!name || !coords || !Number.isFinite(coords[0]) || !Number.isFinite(coords[1])) continue;
    const city = clean(props.city) ?? clean(props.county) ?? name;
    const area = clean(props.locality) ?? clean(props.district) ?? (name !== city ? name : undefined);
    const suggestion: PlaceSuggestion = {
      id: `${clean(props.osm_type) ?? "place"}-${String(props.osm_id ?? `${coords[1]},${coords[0]}`)}`,
      name,
      area,
      city,
      state: clean(props.state),
      country: clean(props.country),
      latitude: coords[1],
      longitude: coords[0],
    };
    const key = `${name}|${city}|${suggestion.state ?? ""}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(suggestion);
    if (out.length >= 7) break;
  }
  return out;
}

type OpenMeteoResult = {
  id?: number; name?: string; latitude?: number; longitude?: number;
  admin1?: string; admin2?: string; admin3?: string; country?: string;
};

export function openMeteoSuggestions(results: unknown): PlaceSuggestion[] {
  if (!Array.isArray(results)) return [];
  const out: PlaceSuggestion[] = [];
  for (const result of results as OpenMeteoResult[]) {
    const name = clean(result.name);
    if (!name || !Number.isFinite(result.latitude) || !Number.isFinite(result.longitude)) continue;
    const city = clean(result.admin2) ?? name;
    out.push({
      id: `om-${result.id ?? `${result.latitude},${result.longitude}`}`,
      name,
      area: name !== city ? name : clean(result.admin3),
      city,
      state: clean(result.admin1),
      country: clean(result.country),
      latitude: result.latitude as number,
      longitude: result.longitude as number,
    });
    if (out.length >= 7) break;
  }
  return out;
}

/** Coarse fixes (office network / IP-grade) can land in the wrong city
 *  entirely, so they must never overwrite a chosen place. */
export function isCoarseFix(accuracyMetres: number | null | undefined): boolean {
  return typeof accuracyMetres === "number" && Number.isFinite(accuracyMetres) && accuracyMetres > 10_000;
}

/** Shown only while location permission is pending/denied and nothing is
 *  saved, so the pill always carries temperature + AQI + area instead of
 *  "Set location". Never persisted; a granted GPS fix replaces it. */
export function fallbackPlace(): WeatherPlace {
  return {
    version: 2, source: "gps", name: "Jaipur", city: "Jaipur",
    state: "Rajasthan", latitude: 26.9124, longitude: 75.7873, savedAt: 0,
  };
}
