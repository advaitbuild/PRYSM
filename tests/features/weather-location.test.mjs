import test from "node:test";
import assert from "node:assert/strict";
import { isCoarseFix, parseSavedPlace, photonSuggestions, placeLabel, suggestionDetail } from "../../lib/weather-location.ts";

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
