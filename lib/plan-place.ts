import { haversineMeters, type LatLng } from "@/lib/geo";

/** A match within this many metres of an existing place is that place, not a new one. */
export const SAME_PLACE_METERS = 75;
/** Undo may delete a place this flow made only while it is this young. */
export const UNDO_DELETE_MINUTES = 10;

type PlanFields = {
  created_by: string;
  status: string;
  place_id: string | null;
  home_user_id: string | null;
  custom_location: string | null;
  place_prompt_done_at?: string | null;
};

/**
 * Should the "Add {place} to the map?" prompt be offered for this plan to this viewer? Only the person who
 * made the plan, only once it is confirmed, only when the location was typed in (no map place, not a home),
 * and only until they add it or say "Don't add it".
 */
export function needsPlacePrompt(plan: PlanFields, viewerId: string): boolean {
  return (
    plan.created_by === viewerId &&
    plan.status === "confirmed" &&
    plan.place_id == null &&
    plan.home_user_id == null &&
    !!plan.custom_location?.trim() &&
    plan.place_prompt_done_at == null
  );
}

/** The existing place within 75 m of a point, nearest first, or null. */
export function placeNear<P extends LatLng & { id: string }>(places: P[], at: LatLng, meters = SAME_PLACE_METERS): P | null {
  let best: { p: P; d: number } | null = null;
  for (const p of places) {
    const d = haversineMeters(p, at);
    if (d <= meters && (!best || d < best.d)) best = { p, d };
  }
  return best ? best.p : null;
}

/** Miles between two points, to one decimal place. */
export function milesBetween(a: LatLng, b: LatLng): number {
  return Math.round((haversineMeters(a, b) / 1609.344) * 10) / 10;
}

/** "1.4 mi away" style text. */
export function milesLabel(miles: number): string {
  return `${miles.toFixed(1)} mi`;
}

export type PlaceMatch = { name: string; address: string; lat: number; lng: number; miles: number };

/** Search results with their distance from the group's map centre. */
export function withMiles(results: { name: string; detail: string; lat: number; lng: number }[], centre: LatLng): PlaceMatch[] {
  return results.map((r) => ({ name: r.name, address: r.detail, lat: r.lat, lng: r.lng, miles: milesBetween(centre, r) }));
}

/** "855 El Camino Real, Palo Alto · 1.4 mi away" (the address part is left out when there isn't one). */
export function matchLine(m: Pick<PlaceMatch, "address" | "miles">): string {
  return [m.address, `${milesLabel(m.miles)} away`].filter(Boolean).join(" · ");
}

/**
 * May "Undo" delete the place? Only if this flow made it (`created`), the caller is who made it, it is under
 * 10 minutes old, and no other plan or post uses it.
 */
export function mayDeleteOnUndo(opts: {
  created: boolean;
  placeCreatedBy: string | null;
  callerId: string;
  placeCreatedAt: string;
  now: Date;
  otherPlans: number;
  posts: number;
}): boolean {
  if (!opts.created || opts.placeCreatedBy !== opts.callerId) return false;
  if (opts.otherPlans > 0 || opts.posts > 0) return false;
  const ageMs = opts.now.getTime() - new Date(opts.placeCreatedAt).getTime();
  return ageMs >= 0 && ageMs < UNDO_DELETE_MINUTES * 60_000;
}
