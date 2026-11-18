// Scrapbook rules that need no database: paging cursor, month headings, the date-and-place line.
import { fmtDateKey, ptDateKey } from "@/lib/time";

export const SCRAPBOOK_PAGE = 10;

/** Where the next page starts: the last post shown, in (happened_on, created_at, id) order. */
export type Cursor = { happenedOn: string; createdAt: string; id: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STAMP_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One string the browser hands back to ask for the next page. */
export function encodeCursor(c: Cursor): string {
  return `${c.happenedOn}|${c.createdAt}|${c.id}`;
}

/**
 * Parses a cursor from the browser. It goes into a database filter, so every part is checked against a
 * strict pattern; anything else is rejected (null), never passed on.
 */
export function parseCursor(raw: string | null | undefined): Cursor | null {
  if (!raw || raw.length > 120) return null;
  const parts = raw.split("|");
  if (parts.length !== 3) return null;
  const [happenedOn, createdAt, id] = parts;
  if (!DATE_RE.test(happenedOn) || !STAMP_RE.test(createdAt) || !UUID_RE.test(id)) return null;
  return { happenedOn, createdAt, id };
}

/**
 * The PostgREST `or` filter for "everything after this cursor" in descending order: an earlier day, or the
 * same day and earlier created, or the same moment and a smaller id. Values are quoted; the cursor must
 * already have passed parseCursor.
 */
export function afterCursorFilter(c: Cursor): string {
  const d = c.happenedOn;
  const t = `"${c.createdAt}"`;
  return `happened_on.lt.${d},and(happened_on.eq.${d},created_at.lt.${t}),and(happened_on.eq.${d},created_at.eq.${t},id.lt.${c.id})`;
}

/** "NOV 14 · THE DISH": the date and place line above a title. */
export function entryTag(happenedOn: string, location: string | null): string {
  const date = fmtDateKey(happenedOn, "MMM d");
  return (location ? `${date} · ${location}` : date).toUpperCase();
}

export type MonthGroup<T> = { key: string; label: string; entries: T[] };

/** Groups entries (already newest first) under month headings such as "November 2026". */
export function groupByMonth<T extends { happenedOn: string }>(entries: T[]): MonthGroup<T>[] {
  const groups: MonthGroup<T>[] = [];
  for (const e of entries) {
    const key = e.happenedOn.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.entries.push(e);
    else groups.push({ key, label: fmtDateKey(`${key}-01`, "MMMM yyyy"), entries: [e] });
  }
  return groups;
}

/** The month heading text: "November", or "October 2025" when it is not the current year. */
export function monthHeading(key: string, now = new Date()): string {
  const sameYear = key.slice(0, 4) === ptDateKey(now).slice(0, 4);
  return fmtDateKey(`${key.slice(0, 7)}-01`, sameYear ? "MMMM" : "MMMM yyyy");
}

/** A first name for a signature: the first word of the display name. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

/** "42 adventures", "1 adventure". */
export const adventureCount = (n: number) => `${n.toLocaleString()} ${n === 1 ? "adventure" : "adventures"}`;

/** Appends a newly loaded page, dropping any post already shown (a post added meanwhile can repeat). */
export function appendUnique<T extends { id: string }>(shown: T[], more: T[]): T[] {
  const seen = new Set(shown.map((e) => e.id));
  return [...shown, ...more.filter((e) => !seen.has(e.id))];
}
