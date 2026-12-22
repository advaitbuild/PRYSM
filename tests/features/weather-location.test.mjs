import test from "node:test";
import assert from "node:assert/strict";
import { cityName, gpsPlace, isCoarseFix, nearestKnownCity, parseSavedPlace, photonSuggestions, placeLabel, shortPlaceLabel, suggestionDetail } from "../../lib/weather-location.ts";

test("legacy saved place without source is dropped", () => {
  assert.equal(parseSavedPlace(JSON.stringify({ name: "Nagpur", latitude: 21.14, longitude: 79.08 })), null);
});

test("manual v2 place is kept and labelled area, city", () => {
  const saved = parseSavedPlace(JSON.stringify({
    version: 2, source: "manual", name: "Malviya Nagar", area: "Malviya Nagar",
    city: "Jaipur", state: "Rajasthan", latitude: 26.85, longitude: 75.81, savedAt: 1,
  }));
  assert.equal(saved.city, "Jaipur");
  assert.equal(placeLabel(saved), "Malviya Nagar, Jaipur");
  assert.equal(placeLabel(null), "Set location");
});

test("photon suggestions carry area, city, state", () => {
  const found = photonSuggestions([{
    geometry: { coordinates: [75.81, 26.85] },
    properties: { name: "Malviya Nagar", city: "Jaipur", state: "Rajasthan", country: "India", osm_type: "N", osm_id: 1 },
  }]);
  assert.equal(found[0].area, "Malviya Nagar");
  assert.equal(found[0].city, "Jaipur");
  assert.equal(suggestionDetail(found[0]), "Jaipur, Rajasthan, India");
});

test("coarse device fixes are rejected", () => {
  assert.equal(isCoarseFix(50_000), true);
  assert.equal(isCoarseFix(40), false);
  assert.equal(isCoarseFix(null), false);
});

import { aqiCategory, parseAirQuality, parseOpenMeteo, weatherCondition } from "../../lib/weather.ts";

test("generic saved label keeps coords so temperature shows, label re-resolves", () => {
  const saved = parseSavedPlace(JSON.stringify({
    version: 2, source: "gps", name: "My location", city: "My location",
    latitude: 26.91, longitude: 75.78, savedAt: 1,
  }));
  assert.equal(saved.latitude, 26.91);
  assert.equal(saved.city, "Current area");
});

test("gps place is usable from coords alone, nearest city labels Jaipur", () => {
  const place = gpsPlace(26.85, 75.81);
  assert.equal(place.city, "Jaipur");
  assert.equal(placeLabel(place), "Jaipur");
  assert.equal(nearestKnownCity(26.85, 75.81).city, "Jaipur");
  const named = gpsPlace(26.85, 75.81, { area: "Malviya Nagar", city: "Jaipur" });
  assert.equal(placeLabel(named), "Malviya Nagar, Jaipur");
  assert.equal(shortPlaceLabel(named), "Malviya Nagar");
  assert.equal(gpsPlace(0, -150).city, "Current area");
});

test("open-meteo current conditions parse with hourly and high/low", () => {
  const reading = parseOpenMeteo({
    timezone: "Asia/Kolkata",
    current: { time: "2026-12-21T21:00", temperature_2m: 17.0, apparent_temperature: 16.9, relative_humidity_2m: 71, weather_code: 2, wind_speed_10m: 4.9 },
    hourly: {
      time: ["2026-12-21T20:00", "2026-12-21T21:00", "2026-12-21T22:00", "2026-12-21T23:00", "2026-12-22T00:00", "2026-12-22T01:00"],
      temperature_2m: [17.6, 16.5, 16.0, 15.6, 15.4, 15.1],
      weather_code: [1, 3, 2, 2, 2, 2],
    },
    daily: { temperature_2m_max: [24.7], temperature_2m_min: [13.1] },
  });
  assert.equal(reading.temperature, 17.0);
  assert.equal(reading.condition, "Partly cloudy");
  assert.equal(reading.feelsLike, 16.9);
  assert.equal(reading.high, 24.7);
  assert.equal(reading.hourly.length, 5);
  assert.equal(reading.hourly[0].time, "2026-12-21T21:00");
  assert.equal(weatherCondition(95), "Thunderstorm");
});

import { sanitizeThemeChoice } from "../../lib/theme.ts";

test("account theme choice sanitizes and rejects junk", () => {
  assert.deepEqual(sanitizeThemeChoice({ variant: "sage", mode: "dark", chosenAt: 5 }),
    { variant: "sage", mode: "dark", chosenAt: 5 });
  assert.equal(sanitizeThemeChoice({ variant: "neon", mode: "dark" }), null);
  assert.equal(sanitizeThemeChoice(null), null);
});

test("air quality parses US AQI with PM values and category", () => {
  const air = parseAirQuality({ current: { us_aqi: 145, pm2_5: 73.6, pm10: 87.5 } });
  assert.equal(air.aqi, 145);
  assert.equal(air.pm25, 73.6);
  assert.equal(aqiCategory(145).label, "Unhealthy for sensitive groups");
  assert.equal(aqiCategory(177).label, "Unhealthy");
  assert.equal(aqiCategory(42).label, "Good");
  assert.equal(aqiCategory(null), null);
});

import { blendWeather, median, stationWeight } from "../../lib/weather.ts";

test("ensemble + fresh station anchor matches Apple benchmark in Jaipur", () => {
  // Seesyawas, Jaipur 08:45 on 2026-12-22: Apple Weather showed 14°.
  // best_match alone said 15.9°; ICON 14.0, ECMWF 14.8, UKMO 14.8,
  // MeteoFrance 14.2, Jaipur airport station 14° at 8.5 km, 18 min old.
  const reading = (temperature, high, low) => ({
    temperature, feelsLike: temperature - 0.4, humidity: 80, windKmh: 4,
    condition: "Cloudy", high, low, hourly: [{ time: "2026-12-22T09:00", temperature: temperature + 3, condition: "Cloudy" }],
    source: "Open-Meteo", observedAt: "2026-12-22T08:45", timezone: "Asia/Kolkata", isModel: true,
  });
  const blended = blendWeather(
    [reading(14.0, 25.3, 11.5), reading(14.8, 23.7, 11.7), reading(14.8, 24.2, 11.3), reading(14.2, 25.0, 12.5)],
    { temperature: 14, observedAt: "2026-12-22T08:30:00.000Z", station: "Jaipur Intl, RJ, IN", distanceKm: 8.5, ageMinutes: 18 },
  );
  assert.equal(Math.round(blended.temperature), 14);
  assert.equal(Math.round(blended.high), 25);
  assert.equal(blended.source, "Live station + models");
  assert.equal(median([1, 3, 2]), 2);
  assert.equal(stationWeight(8.5, 18), 0.65);
  assert.equal(stationWeight(80, 20), 0);
  assert.equal(stationWeight(10, 180), 0);
});

test("civic-body city names shorten to the city for one-line label", () => {
  assert.equal(cityName("Jaipur Municipal Corporation"), "Jaipur");
  assert.equal(placeLabel({ area: "Jaisinghpura Bas Jeerota", city: "Jaipur Municipal Corporation" }),
    "Jaisinghpura Bas Jeerota, Jaipur");
});
