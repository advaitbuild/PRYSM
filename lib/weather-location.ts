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

export function placeLabel(place: Pick<WeatherPlace, "area" | "city"> | null | undefined): string {
  if (!place) return "Set location";
  const area = clean(place.area);
  const city = clean(place.city) ?? "Set location";
  return area && area.toLowerCase() !== city.toLowerCase() ? `${area}, ${city}` : city;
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
    const city = clean(data.city);
    const name = clean(data.name) ?? city;
    if (!city || !name) return null;
    // A generic label saved when reverse-geocoding failed must never stick:
    // dropping it forces a fresh area/city resolution for the same coords
    // via GPS/manual selection instead of showing "My location" forever.
    if (["my location", "current location", "current area"].includes(city.toLowerCase())) return null;
    if (!Number.isFinite(data.latitude) || !Number.isFinite(data.longitude)) return null;
    if (Math.abs(data.latitude as number) > 90 || Math.abs(data.longitude as number) > 180) return null;
    return {
      version: 2,
      source: data.source,
      name,
      area: clean(data.area),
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
