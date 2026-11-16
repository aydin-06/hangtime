// Place search against OpenStreetMap's Nominatim. All provider-specific code lives in this file and
// lib/geocode.ts, so another provider can replace it without touching the UI.
//
// It follows the public usage policy (operations.osmfoundation.org/policies/nominatim): at most one
// request per second from this server, a User-Agent that identifies the app, results cached, requests
// made only when a person asks (never as they type), and the base address swappable by setting
// GEOCODER_URL without a software update.

export type GeocodeResult = { name: string; detail: string; lat: number; lng: number };
export type LatLng = { lat: number; lng: number };

export const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
export const MIN_QUERY = 3;
export const MAX_QUERY = 100;
export const MAX_RESULTS = 6;
export const VIEWBOX_DELTA = 0.15; // degrees either side of the group's map centre
export const MIN_INTERVAL_MS = 1000;
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const TIMEOUT_MS = 5000;
export const DAILY_SEARCH_LIMIT = 30; // searches per member per day
const MAX_CACHE = 500;

export class GeocodeError extends Error {}

export const normalizeQuery = (q: string) => q.replace(/\s+/g, " ").trim();
const cacheKey = (q: string) => normalizeQuery(q).toLowerCase();

/** Nominatim's viewbox is "left,top,right,bottom" (lng, lat, lng, lat). */
export function viewboxAround(center: LatLng, delta = VIEWBOX_DELTA): string {
  const r = (n: number) => Math.round(n * 1e5) / 1e5;
  return `${r(center.lng - delta)},${r(center.lat + delta)},${r(center.lng + delta)},${r(center.lat - delta)}`;
}

/** The search URL. `bounded=0` keeps nearby results first without hiding the rest. */
export function buildSearchUrl(opts: { baseUrl: string; query: string; center?: LatLng }): string {
  const url = new URL(opts.baseUrl);
  url.searchParams.set("q", normalizeQuery(opts.query));
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", String(MAX_RESULTS));
  if (opts.center) {
    url.searchParams.set("viewbox", viewboxAround(opts.center));
    url.searchParams.set("bounded", "0");
  }
  return url.toString();
}

/** Turns Nominatim's JSON into at most six clean results. Anything malformed is skipped. */
export function parseResults(json: unknown): GeocodeResult[] {
  if (!Array.isArray(json)) return [];
  const out: GeocodeResult[] = [];
  const seen = new Set<string>();
  for (const item of json) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const lat = Number(r.lat);
    const lng = Number(r.lon);
    const display = typeof r.display_name === "string" ? r.display_name.trim() : "";
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || !display) continue;

    const own = typeof r.name === "string" ? r.name.trim() : "";
    const name = own || display.split(",")[0].trim();
    const detail = display.startsWith(`${name},`) ? display.slice(name.length + 1).trim() : display === name ? "" : display;
    const key = `${name}|${lat.toFixed(5)}|${lng.toFixed(5)}`;
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push({ name, detail, lat, lng });
    if (out.length === MAX_RESULTS) break;
  }
  return out;
}

export type GeocoderOptions = {
  fetchFn: typeof fetch;
  baseUrl: string;
  userAgent: string;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  minIntervalMs?: number;
  ttlMs?: number;
  timeoutMs?: number;
  maxCache?: number;
};

/**
 * A geocoder with its own cache and one-request-per-second queue. Identical queries (ignoring case
 * and spacing) are answered from memory for 24 hours, and identical queries in flight at the same
 * moment share one request. Failures are never cached.
 */
export function createGeocoder(opts: GeocoderOptions) {
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const minInterval = opts.minIntervalMs ?? MIN_INTERVAL_MS;
  const ttl = opts.ttlMs ?? CACHE_TTL_MS;
  const timeout = opts.timeoutMs ?? TIMEOUT_MS;
  const maxCache = opts.maxCache ?? MAX_CACHE;

  const cache = new Map<string, { at: number; results: GeocodeResult[] }>();
  const inFlight = new Map<string, Promise<GeocodeResult[]>>();
  let tail: Promise<unknown> = Promise.resolve();
  let lastRequestAt = Number.NEGATIVE_INFINITY;

  async function request(query: string, center?: LatLng): Promise<GeocodeResult[]> {
    const wait = lastRequestAt + minInterval - now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = now();
    let res: Response;
    try {
      res = await opts.fetchFn(buildSearchUrl({ baseUrl: opts.baseUrl, query, center }), {
        headers: { "User-Agent": opts.userAgent, Accept: "application/json", "Accept-Language": "en" },
        signal: AbortSignal.timeout(timeout),
        cache: "no-store",
      });
    } catch {
      throw new GeocodeError("The search service didn't answer.");
    }
    if (!res.ok) throw new GeocodeError(`The search service answered ${res.status}.`);
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new GeocodeError("The search service sent something unreadable.");
    }
    return parseResults(json);
  }

  async function search(query: string, center?: LatLng): Promise<GeocodeResult[]> {
    const q = normalizeQuery(query);
    if (q.length < MIN_QUERY) throw new GeocodeError(`Type at least ${MIN_QUERY} characters.`);
    const key = cacheKey(q);

    const hit = cache.get(key);
    if (hit && now() - hit.at < ttl) return hit.results;
    const pending = inFlight.get(key);
    if (pending) return pending;

    const run = tail.then(() => request(q, center));
    tail = run.catch(() => undefined); // one failure must not stall the queue
    const job = run
      .then((results) => {
        cache.delete(key);
        cache.set(key, { at: now(), results });
        while (cache.size > maxCache) cache.delete(cache.keys().next().value as string);
        return results;
      })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, job);
    return job;
  }

  return { search, cacheSize: () => cache.size };
}
