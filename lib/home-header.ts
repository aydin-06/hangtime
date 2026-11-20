import { formatInTimeZone } from "date-fns-tz";
import { findFreeWindows, type AvailabilityData } from "@/lib/availability";
import { fmtSunset } from "@/lib/sun";
import { TZ, addDaysKey, ptDateKey, ptToDate } from "@/lib/time";

/** "Good morning" from 5 AM, "Good afternoon" from noon, "Good evening" from 5 PM (and through the night), Pacific. */
export function greetingFor(now: Date): string {
  const hour = Number(formatInTimeZone(now, TZ, "H"));
  return hour >= 17 || hour < 5 ? "Good evening" : hour >= 12 ? "Good afternoon" : "Good morning";
}

/** "THURSDAY, NOVEMBER 19" is drawn in capitals by CSS; this is the text itself. */
export function datePillText(now: Date): string {
  return formatInTimeZone(now, TZ, "EEEE, MMMM d");
}

/**
 * How many OTHER members are free tonight: free for at least two hours in a row between 5 PM and midnight (Pacific),
 * counting only what is left of tonight. Uses the same availability rules as the group calendar.
 */
export function friendsFreeTonight(data: AvailabilityData, meId: string, now: Date): number {
  const key = ptDateKey(now);
  const evening = ptToDate(key, 17 * 60);
  const midnight = ptToDate(addDaysKey(key, 1), 0);
  const from = now > evening ? now : evening;
  if (from >= midnight) return 0;
  return data.members.filter(
    (m) =>
      m.id !== meId &&
      findFreeWindows({ from, to: midnight, minDurationMin: 120, minPeople: 1, memberIds: [m.id], earliestMin: 17 * 60, latestMin: 1440, now }, data).length > 0,
  ).length;
}

/**
 * The line under the poster: "6 friends are free tonight, and the sun sets at 4:58." Once the sun has set the
 * sunset part is dropped. With nobody free: "Nobody's free tonight yet".
 */
export function tonightLine(freeCount: number, sunset: Date | null, now: Date): string {
  const base = freeCount <= 0 ? "Nobody's free tonight yet" : freeCount === 1 ? "1 friend is free tonight" : `${freeCount} friends are free tonight`;
  return sunset && now < sunset ? `${base}, and the sun sets at ${fmtSunset(sunset)}.` : `${base}.`;
}

/** The name the greeting uses: the last word of the display name ("Always Aroused Aydin" is "Aydin"). */
export function greetingName(displayName: string): string {
  const words = displayName.trim().split(/\s+/).filter(Boolean);
  return words[words.length - 1] ?? "";
}
