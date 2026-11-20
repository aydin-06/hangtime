import "server-only";
import { getSession } from "@/lib/auth";
import { getTrips } from "@/lib/data";
import { SCRAPBOOK_PAGE, afterCursorFilter, encodeCursor, type Cursor } from "@/lib/scrapbook";
import { getReactions } from "@/lib/reactions-data";
import type { ReactionSummary } from "@/lib/reactions";
import { signPaths } from "@/lib/signed-media";

/** One adventure in the Scrapbook, ready to draw. Everything is something the post page already shows. */
export type ScrapbookEntry = {
  id: string;
  title: string;
  body: string;
  happenedOn: string; // yyyy-MM-dd
  location: string | null;
  createdBy: string;
  trip: { slug: string; name: string } | null;
  people: string[]; // member ids
  reactions: ReactionSummary; // counts, mine, and who reacted
  media: { id: string; kind: "image" | "video"; url: string | null; thumbUrl: string | null; width: number | null; height: number | null }[];
};

export type ScrapbookPage = { entries: ScrapbookEntry[]; next: string | null };

type Row = {
  id: string;
  title: string;
  body: string;
  happened_on: string;
  location_text: string | null;
  created_at: string;
  created_by: string;
  trip_id: string | null;
  post_media: { id: string; kind: "image" | "video"; storage_path: string; thumb_path: string | null; width: number | null; height: number | null }[];
  post_people: { user_id: string }[];
};

/** The trip a `?trip=` slug names, or null for none. An unknown slug is also null. */
export async function findTripBySlug(slug: string | null | undefined) {
  if (!slug) return null;
  return (await getTrips()).find((t) => t.slug === slug) ?? null;
}

/** How many visible posts there are, for "42 adventures". Hidden posts never count. */
export async function countScrapbook(tripId: string | null): Promise<number> {
  const { supabase } = await getSession();
  let q = supabase.from("posts").select("id", { count: "exact", head: true }).eq("hidden", false);
  if (tripId) q = q.eq("trip_id", tripId);
  const { count } = await q;
  return count ?? 0;
}

/**
 * A page of adventures, newest first: by the day it happened, then when it was posted, then id.
 * Keyset paging on that triple (never offsets), so a post added meanwhile can't shift later pages.
 * Media URLs are signed for this page only; images use the 600 px thumbnail until opened.
 */
export async function getScrapbookPage(cursor: Cursor | null, tripId: string | null): Promise<ScrapbookPage> {
  const { supabase } = await getSession();
  let q = supabase
    .from("posts")
    .select(
      "id, title, body, happened_on, location_text, created_at, created_by, trip_id, post_media(id, kind, storage_path, thumb_path, width, height), post_people(user_id)",
    )
    .eq("hidden", false)
    .order("happened_on", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .order("sort", { referencedTable: "post_media", ascending: true })
    .limit(SCRAPBOOK_PAGE + 1); // one extra row tells us whether there is more
  if (tripId) q = q.eq("trip_id", tripId);
  if (cursor) q = q.or(afterCursorFilter(cursor));

  const { data, error } = await q;
  if (error) throw error;
  const rows = (data ?? []) as unknown as Row[];
  const hasMore = rows.length > SCRAPBOOK_PAGE;
  const page = rows.slice(0, SCRAPBOOK_PAGE);

  const signed = await signPaths(
    page.flatMap((r) => r.post_media.flatMap((m) => (m.kind === "image" ? [m.thumb_path ?? m.storage_path] : [m.storage_path, m.thumb_path]))),
  );
  const trips = new Map((await getTrips()).map((t) => [t.id, t]));
  const reactions = await getReactions(page.map((r) => r.id)); // one query for the whole page

  const entries = page.map((r): ScrapbookEntry => {
    const trip = r.trip_id ? trips.get(r.trip_id) : undefined;
    return {
      id: r.id,
      title: r.title,
      body: r.body,
      happenedOn: r.happened_on,
      location: r.location_text,
      createdBy: r.created_by,
      trip: trip ? { slug: trip.slug, name: trip.name } : null,
      people: r.post_people.map((p) => p.user_id),
      reactions: reactions.get(r.id)!,
      media: r.post_media.map((m) => {
        if (m.kind === "image") {
          const url = signed[m.thumb_path ?? m.storage_path] ?? null;
          return { id: m.id, kind: "image", url, thumbUrl: url, width: m.width, height: m.height };
        }
        return { id: m.id, kind: "video", url: signed[m.storage_path] ?? null, thumbUrl: m.thumb_path ? (signed[m.thumb_path] ?? null) : null, width: m.width, height: m.height };
      }),
    };
  });

  const last = page[page.length - 1];
  const next = hasMore && last ? encodeCursor({ happenedOn: last.happened_on, createdAt: last.created_at, id: last.id }) : null;
  return { entries, next };
}
