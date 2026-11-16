import { describe, expect, it } from "vitest";
import {
  CACHE_TTL_MS,
  GeocodeError,
  MAX_RESULTS,
  NOMINATIM_URL,
  buildSearchUrl,
  createGeocoder,
  normalizeQuery,
  parseResults,
  viewboxAround,
} from "@/lib/geocode-core";

const raw = (name: string, display: string, lat = "37.45", lon = "-122.16") => ({ name, display_name: display, lat, lon });

/** A fake clock: sleeping advances it, so we can see exactly when each request went out. */
function harness(responder?: (url: string) => unknown, status = 200) {
  let clock = 1_000_000;
  const calls: { at: number; url: string; headers: Record<string, string> }[] = [];
  const fetchFn = (async (url: string, init?: RequestInit) => {
    calls.push({ at: clock, url: String(url), headers: (init?.headers ?? {}) as Record<string, string> });
    const body = responder ? responder(String(url)) : [raw("Blue Bottle Coffee", "Blue Bottle Coffee, University Avenue, Palo Alto")];
    return { ok: status === 200, status, json: async () => body } as Response;
  }) as unknown as typeof fetch;
  const g = createGeocoder({
    fetchFn,
    baseUrl: NOMINATIM_URL,
    userAgent: "Hangtime https://example.app",
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
  });
  return { g, calls, advance: (ms: number) => (clock += ms), now: () => clock };
}

describe("parseResults", () => {
  it("returns a name in semibold and the rest of the address beneath", () => {
    const [r] = parseResults([raw("Blue Bottle Coffee", "Blue Bottle Coffee, 456 University Avenue, Palo Alto, California, United States", "37.4489", "-122.1592")]);
    expect(r).toEqual({ name: "Blue Bottle Coffee", detail: "456 University Avenue, Palo Alto, California, United States", lat: 37.4489, lng: -122.1592 });
  });
  it("falls back to the first part of the address when there is no name", () => {
    const [r] = parseResults([raw("", "Green Library, Escondido Mall, Stanford")]);
    expect(r.name).toBe("Green Library");
    expect(r.detail).toBe("Escondido Mall, Stanford");
  });
  it("keeps the whole address as detail when it does not start with the name", () => {
    const [r] = parseResults([raw("Roble", "Roble Hall, 375 Santa Teresa Street")]);
    expect(r.detail).toBe("Roble Hall, 375 Santa Teresa Street");
  });
  it("skips malformed items and coordinates out of range", () => {
    const out = parseResults([null, 5, "x", {}, raw("A", "A, B", "abc", "1"), raw("B", "B, C", "95", "10"), raw("C", "C, D", "10", "190"), raw("Good", "Good, Place")]);
    expect(out.map((r) => r.name)).toEqual(["Good"]);
  });
  it("returns nothing for a non-array, and at most six results without duplicates", () => {
    expect(parseResults({ error: "x" })).toEqual([]);
    expect(parseResults(null)).toEqual([]);
    const many = Array.from({ length: 12 }, (_, i) => raw(`Place ${i}`, `Place ${i}, Town`, String(37 + i / 100)));
    expect(parseResults(many)).toHaveLength(MAX_RESULTS);
    expect(parseResults([raw("Same", "Same, A"), raw("Same", "Same, A")])).toHaveLength(1);
  });
});

describe("buildSearchUrl", () => {
  it("asks for six jsonv2 results near the group's centre, unbounded", () => {
    const u = new URL(buildSearchUrl({ baseUrl: NOMINATIM_URL, query: "  Blue   Bottle Palo Alto ", center: { lat: 37.4275, lng: -122.1697 } }));
    expect(u.origin + u.pathname).toBe(NOMINATIM_URL);
    expect(u.searchParams.get("q")).toBe("Blue Bottle Palo Alto");
    expect(u.searchParams.get("format")).toBe("jsonv2");
    expect(u.searchParams.get("limit")).toBe("6");
    expect(u.searchParams.get("bounded")).toBe("0");
    expect(u.searchParams.get("viewbox")).toBe("-122.3197,37.5775,-122.0197,37.2775");
  });
  it("omits the viewbox without a centre, and respects a different base address", () => {
    const u = new URL(buildSearchUrl({ baseUrl: "https://geo.example.org/search", query: "zoom" }));
    expect(u.hostname).toBe("geo.example.org");
    expect(u.searchParams.has("viewbox")).toBe(false);
  });
  it("viewbox is left, top, right, bottom", () => {
    expect(viewboxAround({ lat: 10, lng: 20 }, 1)).toBe("19,11,21,9");
  });
  it("normalizes whitespace", () => {
    expect(normalizeQuery("  a \n b  ")).toBe("a b");
  });
});

describe("createGeocoder", () => {
  it("identifies the app with a User-Agent on every request", async () => {
    const { g, calls } = harness();
    await g.search("blue bottle");
    expect(calls[0].headers["User-Agent"]).toBe("Hangtime https://example.app");
  });

  it("answers a repeated query from memory, ignoring case and spacing", async () => {
    const { g, calls } = harness();
    const a = await g.search("Blue Bottle");
    const b = await g.search("  blue   bottle ");
    expect(calls).toHaveLength(1);
    expect(b).toEqual(a);
  });

  it("asks again after 24 hours", async () => {
    const { g, calls, advance } = harness();
    await g.search("blue bottle");
    advance(CACHE_TTL_MS - 1000);
    await g.search("blue bottle");
    expect(calls).toHaveLength(1);
    advance(2000);
    await g.search("blue bottle");
    expect(calls).toHaveLength(2);
  });

  it("never sends more than one request per second", async () => {
    const { g, calls } = harness();
    await Promise.all([g.search("one query"), g.search("two query"), g.search("three query")]);
    expect(calls).toHaveLength(3);
    expect(calls[1].at - calls[0].at).toBeGreaterThanOrEqual(1000);
    expect(calls[2].at - calls[1].at).toBeGreaterThanOrEqual(1000);
  });

  it("does not make someone wait when the last request was long ago", async () => {
    const { g, calls, advance } = harness();
    await g.search("first one");
    advance(5000);
    const before = calls.length;
    await g.search("second one");
    expect(calls.length).toBe(before + 1);
    expect(calls[1].at - calls[0].at).toBe(5000); // no extra wait
  });

  it("shares one request between identical queries made at the same moment", async () => {
    const { g, calls } = harness();
    const [a, b] = await Promise.all([g.search("same query"), g.search("Same Query")]);
    expect(calls).toHaveLength(1);
    expect(a).toEqual(b);
  });

  it("rejects a query under three characters before calling the service", async () => {
    const { g, calls } = harness();
    await expect(g.search("ab")).rejects.toBeInstanceOf(GeocodeError);
    await expect(g.search("   a  ")).rejects.toBeInstanceOf(GeocodeError);
    expect(calls).toHaveLength(0);
  });

  it("turns service errors into GeocodeError and does not cache them", async () => {
    const bad = harness(undefined, 503);
    await expect(bad.g.search("anything")).rejects.toBeInstanceOf(GeocodeError);
    await expect(bad.g.search("anything")).rejects.toBeInstanceOf(GeocodeError);
    expect(bad.calls).toHaveLength(2); // asked again, not served from a cached failure
  });

  it("turns a network failure into GeocodeError, and the queue keeps working afterwards", async () => {
    let fail = true;
    const g = createGeocoder({
      fetchFn: (async () => {
        if (fail) throw new Error("socket hang up");
        return { ok: true, status: 200, json: async () => [raw("Ok", "Ok, Town")] } as Response;
      }) as unknown as typeof fetch,
      baseUrl: NOMINATIM_URL,
      userAgent: "x",
      sleep: async () => undefined,
    });
    await expect(g.search("first try")).rejects.toBeInstanceOf(GeocodeError);
    fail = false;
    expect((await g.search("second try"))[0].name).toBe("Ok");
  });

  it("caches an empty result too, so a failed lookup is not repeated", async () => {
    const { g, calls } = harness(() => []);
    expect(await g.search("zzzzzz")).toEqual([]);
    expect(await g.search("zzzzzz")).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it("keeps the cache from growing without limit", async () => {
    let clock = 0;
    const g = createGeocoder({
      fetchFn: (async () => ({ ok: true, status: 200, json: async () => [raw("X", "X, Y")] }) as Response) as unknown as typeof fetch,
      baseUrl: NOMINATIM_URL,
      userAgent: "x",
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      },
      maxCache: 3,
    });
    for (const q of ["query a", "query b", "query c", "query d", "query e"]) await g.search(q);
    expect(g.cacheSize()).toBe(3);
  });
});
