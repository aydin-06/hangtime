// Display rules for trip pages. Pure, so the time-zone and travel rules are tested.
import { formatInTimeZone } from "date-fns-tz";
import type { TripItem, TripTravel } from "@/lib/types";

/**
 * Formats a clock time stored without a zone ("2027-01-08T19:00:00") exactly as written.
 * Trip times are never converted to Pacific or to the viewer's zone, so this reads the digits in
 * UTC and prints them in UTC, which leaves them untouched wherever the server runs.
 */
export function fmtLocal(ts: string | null | undefined, pattern: string): string {
  if (!ts) return "";
  const d = new Date(`${ts.slice(0, 19)}Z`);
  return Number.isNaN(d.getTime()) ? "" : formatInTimeZone(d, "UTC", pattern);
}

/** "9 PM" or "9:30 PM". */
export function fmtLocalTime(ts: string | null | undefined): string {
  if (!ts) return "";
  return fmtLocal(ts, ts.slice(14, 16) === "00" ? "h a" : "h:mm a");
}

/** A midnight start means "no set time" (that is how pinned ideas without a time are stored). */
export function hasClockTime(ts: string | null | undefined): boolean {
  return !!ts && ts.slice(11, 16) !== "00:00";
}

/** "Times are Pacific Standard Time": the trip's own zone, spelled out. */
export function tzCaption(timezone: string, on: string): string {
  try {
    const name = new Intl.DateTimeFormat("en-US", { timeZone: timezone, timeZoneName: "long" })
      .formatToParts(new Date(`${on}T12:00:00Z`))
      .find((p) => p.type === "timeZoneName")?.value;
    return `Times are ${name ?? timezone}`;
  } catch {
    return `Times are in ${timezone}`;
  }
}

export type ItineraryDay = { day: string | null; items: TripItem[] };

/**
 * Itinerary items grouped under each day of the trip in time order. Untimed items on a day come
 * first. Items with no date at all go in a final group. Items dated outside the trip still show,
 * under their own date, so nothing disappears if the trip's dates change.
 */
export function groupItinerary(items: TripItem[], days: string[]): ItineraryDay[] {
  const byDay = new Map<string, TripItem[]>();
  const undated: TripItem[] = [];
  for (const it of items) {
    const day = it.starts_at?.slice(0, 10);
    if (!day) undated.push(it);
    else byDay.set(day, [...(byDay.get(day) ?? []), it]);
  }
  const order = (a: TripItem, b: TripItem) =>
    (a.starts_at ?? "").localeCompare(b.starts_at ?? "") || a.sort - b.sort || a.title.localeCompare(b.title);

  const keys = [...new Set([...days, ...byDay.keys()])].sort();
  const out: ItineraryDay[] = keys.map((day) => ({ day, items: (byDay.get(day) ?? []).sort(order) }));
  if (undated.length > 0) out.push({ day: null, items: undated.sort(order) });
  return out;
}

export type LegView = {
  how: string; // "United 1234", "Driving, 3 seats free", "Flight"
  place: string | null; // "from SFO" / "to SFO"
  when: string | null; // "Fri Jan 8, 3:40 PM"
  note: string | null; // shown when it isn't already the "how"
};

/** One arriving or leaving leg, as the travel table shows it. */
export function describeLeg(leg: TripTravel): LegView {
  const note = leg.note?.trim() || null;
  const flightName = [leg.carrier, leg.number].map((s) => s?.trim()).filter(Boolean).join(" ");

  let how: string;
  let leftover = note;
  if (leg.mode === "car") {
    how = note ?? "Driving"; // "Driving, 3 seats free" is typed into the note
    leftover = null;
  } else if (leg.mode === "flight") {
    how = flightName || "Flight";
  } else {
    how = note ?? "Other";
    leftover = null;
  }

  const arriving = leg.direction === "arriving";
  const placeName = (arriving ? leg.from_place : leg.to_place)?.trim();
  const place = placeName ? `${arriving ? "from" : "to"} ${placeName}` : null;
  const at = arriving ? leg.arrives_at : leg.departs_at;
  const when = at ? fmtLocal(at, "EEE MMM d, h:mm a") : null;
  return { how, place, when, note: leftover };
}

/** The label shown after a time, because a departure and an arrival can be in different zones. */
export const LOCAL_TIME_LABEL = "local time";
