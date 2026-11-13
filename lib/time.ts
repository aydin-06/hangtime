import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

/** Every time in the app is shown and interpreted in Pacific time. */
export const TZ = "America/Los_Angeles";

/** Grid conventions: 08:00 to 24:00 in 30-minute slots, Monday = 0. */
export const GRID_START_MIN = 480;
export const GRID_END_MIN = 1440;
export const SLOT_MIN = 30;
export const GRID_ROWS = (GRID_END_MIN - GRID_START_MIN) / SLOT_MIN; // 32
export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAY_NAMES_LONG = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

/** 'yyyy-MM-dd' for the Pacific calendar day containing `d`. */
export function ptDateKey(d: Date): string {
  return formatInTimeZone(d, TZ, "yyyy-MM-dd");
}

/** Minutes after midnight, Pacific, for `d`. */
export function ptMinutes(d: Date): number {
  return (
    Number(formatInTimeZone(d, TZ, "H")) * 60 +
    Number(formatInTimeZone(d, TZ, "m"))
  );
}

/** 0 = Monday ... 6 = Sunday, Pacific. */
export function ptDow(d: Date): number {
  return Number(formatInTimeZone(d, TZ, "i")) - 1;
}

/** Add whole days to a 'yyyy-MM-dd' key (calendar arithmetic, DST-safe). */
export function addDaysKey(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** Monday of the Pacific week that contains `d`, as a date key. */
export function weekStartKey(d: Date): string {
  return addDaysKey(ptDateKey(d), -ptDow(d));
}

/** The instant at `minutes` after midnight Pacific on `dateKey`. 1440 = next midnight. */
export function ptToDate(dateKey: string, minutes: number): Date {
  if (minutes >= 1440) return ptToDate(addDaysKey(dateKey, 1), minutes - 1440);
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return fromZonedTime(`${dateKey}T${h}:${m}:00`, TZ);
}

/** Parse form inputs ('yyyy-MM-dd', 'HH:mm') as Pacific time. */
export function parsePtInput(dateKey: string, time: string): Date {
  const [h, m] = time.split(":").map(Number);
  return ptToDate(dateKey, h * 60 + m);
}

export function fmtTime(d: Date): string {
  return formatInTimeZone(d, TZ, "h:mm a");
}

export function fmtTimeShort(d: Date): string {
  const m = Number(formatInTimeZone(d, TZ, "m"));
  return formatInTimeZone(d, TZ, m === 0 ? "h a" : "h:mm a");
}

export function fmtDay(d: Date): string {
  return formatInTimeZone(d, TZ, "EEE, MMM d");
}

export function fmtDayLong(d: Date): string {
  return formatInTimeZone(d, TZ, "EEEE, MMM d");
}

/** "Fri, Nov 14 · 7:00–9:00 PM" */
export function fmtRange(start: Date, end: Date): string {
  const sameMeridiem =
    formatInTimeZone(start, TZ, "a") === formatInTimeZone(end, TZ, "a");
  const s = sameMeridiem
    ? formatInTimeZone(start, TZ, "h:mm")
    : formatInTimeZone(start, TZ, "h:mm a");
  return `${fmtDay(start)} · ${s} to ${fmtTime(end)}`;
}

export function fmtDateKey(key: string, pattern = "EEE, MMM d"): string {
  return formatInTimeZone(ptToDate(key, 720), TZ, pattern);
}

/** Minutes-of-day to a label: 480 → "8 AM", 510 → "8:30 AM", 1440 → "12 AM". */
export function minutesLabel(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return mm === 0 ? `${h12} ${suffix}` : `${h12}:${String(mm).padStart(2, "0")} ${suffix}`;
}

/** 'HH:mm' for an <input type="time"> */
export function toTimeInput(d: Date): string {
  return formatInTimeZone(d, TZ, "HH:mm");
}

/** 'yyyy-MM-dd' for an <input type="date"> */
export function toDateInput(d: Date): string {
  return ptDateKey(d);
}

export function todayKey(now = new Date()): string {
  return ptDateKey(now);
}

/** "Nov 9 to 15", or "Oct 27 to Nov 2" across a month boundary. */
export function fmtWeekRange(mondayKey: string): string {
  const sunKey = addDaysKey(mondayKey, 6);
  const sameMonth = mondayKey.slice(5, 7) === sunKey.slice(5, 7);
  return `${fmtDateKey(mondayKey, "MMM d")} to ${fmtDateKey(sunKey, sameMonth ? "d" : "MMM d")}`;
}

/** Hour as a spoken word for headlines: 16:00 -> "four", 16:30 -> "4:30". */
const WORDS = ["twelve","one","two","three","four","five","six","seven","eight","nine","ten","eleven"];
export function spokenTime(d: Date): string {
  const h = Number(formatInTimeZone(d, TZ, "H"));
  const m = Number(formatInTimeZone(d, TZ, "m"));
  return m === 0 ? WORDS[h % 12] : `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")}`;
}

const COUNT_WORDS = ["Nobody","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve"];
export function spokenCount(n: number): string {
  return COUNT_WORDS[n] ?? String(n);
}

/** "4:00 to 6:30 PM" or "11:00 AM to 2:00 PM" (no date). */
export function fmtTimeSpan(start: Date, end: Date): string {
  const same = formatInTimeZone(start, TZ, "a") === formatInTimeZone(end, TZ, "a");
  const s = same ? formatInTimeZone(start, TZ, "h:mm") : fmtTime(start);
  return `${s} to ${fmtTime(end)}`;
}
