import type { Place, PlanWithRsvps } from "./types";
import type { PlanFormInitial } from "@/components/plans/PlanForm";
import { DEFAULT_PLAN_COLOR, PLAN_COLORS, type PlanColorKey } from "./colors";
import { toDateInput, toTimeInput, todayKey } from "./time";

export const DAY_MS = 24 * 60 * 60 * 1000;

/** The text shown for a plan's location. */
export function planWhere(plan: PlanWithRsvps, placesById: Map<string, Place>): string {
  if (plan.place_id) {
    const p = placesById.get(plan.place_id);
    if (p) return p.name;
  }
  return plan.custom_location ?? "Location TBD";
}

/**
 * Upcoming: not finished yet, and not cancelled more than 24 hours ago.
 * Past: finished, or cancelled over a day ago.
 */
export function splitPlans(plans: PlanWithRsvps[], now = new Date()) {
  const upcoming: PlanWithRsvps[] = [];
  const past: PlanWithRsvps[] = [];
  for (const p of plans) {
    const ended = new Date(p.ends_at) <= now;
    const staleCancel =
      p.status === "cancelled" &&
      !!p.cancelled_at &&
      now.getTime() - new Date(p.cancelled_at).getTime() > DAY_MS;
    (ended || staleCancel ? past : upcoming).push(p);
  }
  upcoming.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  past.sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  return { upcoming, past };
}

export function planToFormInitial(plan: PlanWithRsvps): PlanFormInitial {
  const s = new Date(plan.starts_at);
  const e = new Date(plan.ends_at);
  return {
    title: plan.title,
    date: toDateInput(s),
    start: toTimeInput(s),
    end: toTimeInput(e),
    placeId: plan.place_id,
    customLocation: plan.custom_location ?? "",
    description: plan.description ?? "",
    minIn: plan.min_in,
    tripId: plan.trip_id,
    homeUserId: plan.home_user_id,
    color: (plan.color in PLAN_COLORS ? plan.color : DEFAULT_PLAN_COLOR) as PlanColorKey,
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Build the new-plan form's starting values from query parameters. */
export function initialFromParams(
  sp: Record<string, string | string[] | undefined>,
  places: Place[],
  trips: { id: string; slug: string; name: string }[] = [],
): PlanFormInitial {
  const get = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const place = get("place");
  const minIn = Number(get("min"));
  // ?trip=<slug> preselects the trip and, unless a title was given, suggests "<Trip name> planning".
  const trip = trips.find((t) => t.slug === get("trip"));
  return {
    title: (get("title") || (trip ? `${trip.name} planning` : "")).slice(0, 80),
    tripId: trip?.id ?? null,
    homeUserId: null,
    color: DEFAULT_PLAN_COLOR,
    date: DATE_RE.test(get("date")) ? get("date") : todayKey(),
    start: TIME_RE.test(get("start")) ? get("start") : "19:00",
    end: TIME_RE.test(get("end")) ? get("end") : "21:00",
    placeId: UUID_RE.test(place) && places.some((p) => p.id === place) ? place : null,
    customLocation: get("location").slice(0, 80),
    description: get("description").slice(0, 500),
    minIn: Number.isInteger(minIn) && minIn >= 1 && minIn <= 50 ? minIn : 3,
  };
}
