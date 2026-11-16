import { z } from "zod";
import { getProfile, getSession } from "@/lib/auth";
import { getGroup } from "@/lib/data";
import { DAILY_SEARCH_LIMIT, GeocodeError, MAX_QUERY, MIN_QUERY, normalizeQuery } from "@/lib/geocode-core";
import { searchPlaces } from "@/lib/geocode";

export const runtime = "nodejs";
export const maxDuration = 30;

const query = z.string().transform(normalizeQuery).pipe(z.string().min(MIN_QUERY).max(MAX_QUERY));

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

// GET /api/geocode?q=... Members only. The browser never calls the search service itself: this route
// does, within the service's usage policy (one request a second, cached), and each member may run
// DAILY_SEARCH_LIMIT searches a day.
export async function GET(req: Request) {
  const { supabase, userId } = await getSession();
  if (!userId || !(await getProfile())) return json({ error: "unauthorized" }, 401);

  const parsed = query.safeParse(new URL(req.url).searchParams.get("q") ?? "");
  if (!parsed.success) {
    return json({ error: "bad_query", message: `Type at least ${MIN_QUERY} characters.` }, 400);
  }

  const { data: used, error: usageError } = await supabase.rpc("bump_geocode_usage");
  if (usageError) return json({ error: "unavailable", message: "Search is unavailable right now. Place the pin by hand." }, 503);
  if ((used as number) > DAILY_SEARCH_LIMIT) {
    return json(
      { error: "daily_limit", message: `You've used all ${DAILY_SEARCH_LIMIT} place searches for today. Place the pin by hand, or try again tomorrow.` },
      429,
    );
  }

  const group = await getGroup();
  try {
    const results = await searchPlaces(parsed.data, { lat: group.center_lat, lng: group.center_lng });
    return json({ results });
  } catch (e) {
    if (!(e instanceof GeocodeError)) throw e;
    return json({ error: "unavailable", message: "Search is unavailable right now. Place the pin by hand." }, 503);
  }
}
