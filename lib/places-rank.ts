import { fmtDateKey, ptDateKey, ptToDate } from "@/lib/time";

export type Medal = "gold" | "silver" | "bronze";
export type PlaceRank = { count: number; lastAt: string; rank: number; medal: Medal | null };

/** How far back a hang counts. */
export const HANG_WINDOW_DAYS = 90;

/** Gold, silver and bronze marker colours (a dark ink star sits on each). */
export const MEDAL_COLORS: Record<Medal, string> = { gold: "#F2B84B", silver: "#C9CED3", bronze: "#CD8A52" };
export const MEDAL_LABELS: Record<Medal, string> = { gold: "Gold", silver: "Silver", bronze: "Bronze" };

/** Rank 1 to 3 is gold, 4 to 6 silver, 7 to 9 bronze, anything after that has no medal. */
export function medalForRank(rank: number): Medal | null {
  if (rank >= 1 && rank <= 3) return "gold";
  if (rank >= 4 && rank <= 6) return "silver";
  if (rank >= 7 && rank <= 9) return "bronze";
  return null;
}

/** A hang's time in ms. A bare date ('yyyy-MM-dd', a post's day) counts as noon Pacific that day. */
function hangMs(at: string): number {
  return /^\d{4}-\d{2}-\d{2}$/.test(at) ? ptToDate(at, 720).getTime() : new Date(at).getTime();
}

/**
 * Ranks the places people actually go. Only hangs in the last 90 days, up to `now`, count; only places with
 * at least one are ranked. Order: most hangs, then the most recent hang, then name.
 *
 * `hangs` are confirmed plans (the time they ended) and standalone posts (the day it happened), each tagged
 * with the place. `names` is only used for the last tie-break.
 */
export function rankPlaces(
  hangs: { placeId: string; at: string }[],
  names: Record<string, string>,
  now: Date = new Date(),
): Map<string, PlaceRank> {
  const until = now.getTime();
  const since = until - HANG_WINDOW_DAYS * 86_400_000;
  const byPlace = new Map<string, { count: number; last: number; lastAt: string }>();
  for (const h of hangs) {
    const t = hangMs(h.at);
    if (Number.isNaN(t) || t < since || t > until) continue;
    const e = byPlace.get(h.placeId);
    if (!e) byPlace.set(h.placeId, { count: 1, last: t, lastAt: h.at });
    else {
      e.count += 1;
      if (t > e.last) {
        e.last = t;
        e.lastAt = h.at;
      }
    }
  }
  const ordered = [...byPlace].sort(
    ([ia, a], [ib, b]) =>
      b.count - a.count || b.last - a.last || (names[ia] ?? "").localeCompare(names[ib] ?? "", "en", { sensitivity: "base" }) || ia.localeCompare(ib),
  );
  const out = new Map<string, PlaceRank>();
  ordered.forEach(([id, e], i) => out.set(id, { count: e.count, lastAt: e.lastAt, rank: i + 1, medal: medalForRank(i + 1) }));
  return out;
}

/** "Coho, gold, number 1 spot" for a marker's title and alt text. */
export function medalName(name: string, r: PlaceRank | undefined | null): string {
  return r?.medal ? `${name}, ${r.medal}, number ${r.rank} spot` : name;
}

/** "6 hangs · last one Nov 9", "1 hang · last one Nov 9", or "No hangs in the last 3 months". */
export function hangLine(r: PlaceRank | undefined | null): string {
  if (!r || r.count < 1) return "No hangs in the last 3 months";
  const key = /^\d{4}-\d{2}-\d{2}$/.test(r.lastAt) ? r.lastAt : ptDateKey(new Date(r.lastAt));
  return `${r.count} ${r.count === 1 ? "hang" : "hangs"} · last one ${fmtDateKey(key, "MMM d")}`;
}

/** "Gold · #1 spot" (null for a place without a medal). */
export function medalChipText(r: PlaceRank | undefined | null): string | null {
  return r?.medal ? `${MEDAL_LABELS[r.medal]} · #${r.rank} spot` : null;
}
