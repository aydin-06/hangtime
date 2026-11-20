import SunCalc from "suncalc";
import { formatInTimeZone } from "date-fns-tz";
import { TZ, ptDateKey, ptToDate } from "@/lib/time";

/** When the sun sets on a Pacific calendar day, at a place (the group's map centre). */
export function sunsetOn(dateKey: string, lat: number, lng: number): Date {
  // SunCalc works from the moment it is given, so ask about noon on that day, Pacific.
  return SunCalc.getTimes(ptToDate(dateKey, 12 * 60), lat, lng).sunset;
}

/** "4:58": the time in Pacific, without AM or PM (the line is about the evening). */
export function fmtSunset(d: Date): string {
  return formatInTimeZone(d, TZ, "h:mm");
}

/** Today's sunset, or null when the sun does not set there today (polar places) or the date is invalid. */
export function sunsetToday(now: Date, lat: number, lng: number): Date | null {
  const d = sunsetOn(ptDateKey(now), lat, lng);
  return Number.isNaN(d.getTime()) ? null : d;
}
