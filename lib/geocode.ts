import "server-only";
import { createGeocoder, NOMINATIM_URL, type GeocodeResult, type LatLng } from "@/lib/geocode-core";
import { publicEnv } from "@/lib/env";

export type { GeocodeResult };

/** Both are optional. GEOCODER_URL lets the search service be switched without a code change. */
function geocoderConfig() {
  const baseUrl = process.env.GEOCODER_URL || NOMINATIM_URL;
  const userAgent = process.env.GEOCODER_USER_AGENT || [publicEnv.appName, publicEnv.siteUrl].filter(Boolean).join(" ");
  return { baseUrl, userAgent };
}

let geocoder: ReturnType<typeof createGeocoder> | null = null;

/**
 * Searches for places by name. Results come from OpenStreetMap's Nominatim (or GEOCODER_URL), ranked
 * toward `center`. One outgoing request per second at most, and answers are cached for 24 hours.
 * (The queue and cache live in this server process's memory.) Throws GeocodeError on failure.
 */
export function searchPlaces(query: string, center?: LatLng): Promise<GeocodeResult[]> {
  geocoder ??= createGeocoder({ fetchFn: fetch, ...geocoderConfig() });
  return geocoder.search(query, center);
}
