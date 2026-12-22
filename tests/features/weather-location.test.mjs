import test from "node:test";
import assert from "node:assert/strict";
import { gpsPlace, isCoarseFix, nearestKnownCity, parseSavedPlace, photonSuggestions, placeLabel, shortPlaceLabel, suggestionDetail } from "../../lib/weather-location.ts";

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
