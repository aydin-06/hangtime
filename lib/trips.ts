import { formatInTimeZone } from "date-fns-tz";

// Trip dates are plain calendar dates in the trip's own time zone. Nothing here converts
// them to Pacific time.

export type TripLike = {
  start_date: string; // yyyy-MM-dd
  end_date: string;
  timezone: string;
  archived_at: string | null;
};

export type TripStatus = "upcoming" | "ongoing" | "past";

const DAY_MS = 86_400_000;

/** Today's date in the trip's time zone. */
export function todayIn(timezone: string, now = new Date()): string {
  return formatInTimeZone(now, timezone, "yyyy-MM-dd");
}

/** Whole days from a to b (both yyyy-MM-dd). Negative when b is earlier. */
export function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

/** Past when the end date is before today in the trip's zone, or the trip was archived. */
export function tripStatus(t: TripLike, now = new Date()): TripStatus {
  if (t.archived_at) return "past";
  const today = todayIn(t.timezone, now);
  if (t.end_date < today) return "past";
  if (t.start_date <= today) return "ongoing";
  return "upcoming";
}

/** Trips that haven't ended and weren't archived, soonest first. For the plan form and the chatbot. */
export function upcomingTrips<T extends TripLike>(trips: T[], now = new Date()): T[] {
  return trips.filter((t) => tripStatus(t, now) !== "past").sort((a, b) => a.start_date.localeCompare(b.start_date));
}

/** "54 days", "1 day", "Today", "Now" while it's on, "Past" afterwards. */
export function countdownLabel(t: TripLike, now = new Date()): string {
  const status = tripStatus(t, now);
  if (status === "past") return "Past";
  if (status === "ongoing") return "Now";
  const n = dayDiff(todayIn(t.timezone, now), t.start_date);
  if (n <= 0) return "Today";
  return n === 1 ? "1 day" : `${n} days`;
}

const fmt = (key: string, pattern: string) =>
  formatInTimeZone(new Date(`${key}T12:00:00Z`), "UTC", pattern);

/** "Jan 8 to 10", "Jan 30 to Feb 2", or "Jan 8" for a single day. */
export function tripRange(t: Pick<TripLike, "start_date" | "end_date">): string {
  if (t.start_date === t.end_date) return fmt(t.start_date, "MMM d");
  const sameMonth = t.start_date.slice(0, 7) === t.end_date.slice(0, 7);
  return `${fmt(t.start_date, "MMM d")} to ${fmt(t.end_date, sameMonth ? "d" : "MMM d")}`;
}

/** The days of a trip, in order, as yyyy-MM-dd keys. */
export function tripDays(t: Pick<TripLike, "start_date" | "end_date">): string[] {
  const n = dayDiff(t.start_date, t.end_date);
  return Array.from({ length: n + 1 }, (_, i) =>
    new Date(Date.parse(`${t.start_date}T00:00:00Z`) + i * DAY_MS).toISOString().slice(0, 10),
  );
}

/** The post form's Trip select: past trips first (most recent first), then upcoming ones soonest first. */
export function tripsForPicker<T extends TripLike>(trips: T[], now = new Date()): T[] {
  const past = trips.filter((t) => tripStatus(t, now) === "past").sort((a, b) => b.end_date.localeCompare(a.end_date));
  const rest = trips.filter((t) => tripStatus(t, now) !== "past").sort((a, b) => a.start_date.localeCompare(b.start_date));
  return [...past, ...rest];
}
