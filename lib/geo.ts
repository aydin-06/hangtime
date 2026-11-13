export type LatLng = { lat: number; lng: number };

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Straight-line distance in metres. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Estimated walking minutes: straight-line distance x 1.3 (real paths are
 * longer) at 80 m/min, rounded up. Always present these as "about N min walk".
 */
export function walkMinutes(a: LatLng, b: LatLng): number {
  return Math.ceil((haversineMeters(a, b) * 1.3) / 80);
}

export type PlaceWalk<P> = {
  place: P;
  avgWalk: number;
  maxWalk: number;
  counted: number; // members that have a home pin
};

/**
 * For each place, the average and maximum walk from the given members' homes,
 * sorted by average ascending. Members without a home pin are ignored.
 * Places that no member has a home for sort last with zeroes.
 */
export function rankPlacesForPeople<P extends LatLng>(
  places: P[],
  homes: (LatLng | null | undefined)[],
): PlaceWalk<P>[] {
  const pins = homes.filter((h): h is LatLng => !!h);
  const ranked = places.map((place) => {
    if (pins.length === 0) {
      return { place, avgWalk: 0, maxWalk: 0, counted: 0 };
    }
    const walks = pins.map((h) => walkMinutes(h, place));
    const sum = walks.reduce((s, w) => s + w, 0);
    return {
      place,
      avgWalk: Math.round(sum / walks.length),
      maxWalk: Math.max(...walks),
      counted: walks.length,
    };
  });
  if (pins.length === 0) return ranked;
  return ranked.sort((x, y) => x.avgWalk - y.avgWalk || x.maxWalk - y.maxWalk);
}
