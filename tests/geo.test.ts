import { describe, expect, it } from "vitest";
import { haversineMeters, rankPlacesForPeople, walkMinutes } from "@/lib/geo";

const origin = { lat: 37.4275, lng: -122.1697 };
// ~1000 m due north
const north1km = { lat: origin.lat + 0.0089932, lng: origin.lng };

describe("haversineMeters", () => {
  it("is zero for the same point", () => {
    expect(haversineMeters(origin, origin)).toBe(0);
  });
  it("is about 111 km per degree of latitude", () => {
    const d = haversineMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
    expect(d).toBeGreaterThan(111_000);
    expect(d).toBeLessThan(111_400);
  });
  it("is symmetric", () => {
    expect(haversineMeters(origin, north1km)).toBeCloseTo(
      haversineMeters(north1km, origin),
      6,
    );
  });
});

describe("walkMinutes", () => {
  it("is 0 for the same point", () => {
    expect(walkMinutes(origin, origin)).toBe(0);
  });
  it("uses a 1.3 path factor at 80 m/min and rounds up", () => {
    const m = haversineMeters(origin, north1km);
    expect(m).toBeGreaterThan(999);
    expect(m).toBeLessThan(1001);
    expect(walkMinutes(origin, north1km)).toBe(17); // 1000 * 1.3 / 80 = 16.25 -> 17
  });
});

describe("rankPlacesForPeople", () => {
  const near = { lat: origin.lat + 0.001, lng: origin.lng, name: "near" };
  const mid = { lat: origin.lat + 0.004, lng: origin.lng, name: "mid" };
  const far = { lat: origin.lat + 0.009, lng: origin.lng, name: "far" };

  it("sorts by average walk ascending", () => {
    const ranked = rankPlacesForPeople([far, near, mid], [origin, origin]);
    expect(ranked.map((r) => r.place.name)).toEqual(["near", "mid", "far"]);
    expect(ranked[0].avgWalk).toBeLessThan(ranked[2].avgWalk);
  });

  it("reports average and maximum across members", () => {
    const [r] = rankPlacesForPeople([mid], [origin, { lat: mid.lat, lng: mid.lng }]);
    expect(r.maxWalk).toBeGreaterThan(r.avgWalk);
    expect(r.counted).toBe(2);
  });

  it("ignores members without a home pin", () => {
    const withNull = rankPlacesForPeople([near], [origin, null, undefined]);
    const without = rankPlacesForPeople([near], [origin]);
    expect(withNull[0].avgWalk).toBe(without[0].avgWalk);
    expect(withNull[0].counted).toBe(1);
  });

  it("returns places unranked with zero walks when nobody has a pin", () => {
    const out = rankPlacesForPeople([far, near], [null]);
    expect(out.map((r) => r.place.name)).toEqual(["far", "near"]);
    expect(out[0].counted).toBe(0);
  });
});
