import { addDaysKey, fmtDateKey, ptDateKey, ptToDate } from "@/lib/time";

/**
 * Month arithmetic for the date picker, all on plain date keys ('yyyy-MM-dd') and month keys
 * ('yyyy-MM'), so the browser's time zone never matters.
 */

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export type GridMode = "week" | "day";

/** 'yyyy-MM' for a date key. */
export function monthOf(dateKey: string): string {
  return dateKey.slice(0, 7);
}

/** Month key plus (or minus) whole months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return t.toISOString().slice(0, 7);
}

export function firstOfMonth(month: string): string {
  return `${month}-01`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** "November 2026". */
export function monthTitle(month: string): string {
  return fmtDateKey(firstOfMonth(month), "MMMM yyyy");
}

/** 0 = Monday ... 6 = Sunday for a date key. */
function dowOf(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/** Monday on or before a date key. */
export function mondayOf(dateKey: string): string {
  return addDaysKey(dateKey, -dowOf(dateKey));
}

export type MonthWeek = {
  monday: string;
  /** Seven cells, Monday first: a date key, or null outside the month (no days from other months). */
  cells: (string | null)[];
};

/** The weeks of a month. A week that begins in the previous month keeps that Monday. */
export function monthGrid(month: string): MonthWeek[] {
  const first = firstOfMonth(month);
  const count = daysInMonth(month);
  const weeks: MonthWeek[] = [];
  let monday = mondayOf(first);
  for (;;) {
    const cells = Array.from({ length: 7 }, (_, i) => {
      const k = addDaysKey(monday, i);
      return monthOf(k) === month ? k : null;
    });
    weeks.push({ monday, cells });
    monday = addDaysKey(monday, 7);
    if (monthOf(monday) !== month || Number(monday.slice(8)) > count) break;
  }
  return weeks;
}

/** True when any day of the week starting at `monday` falls in `month`. */
export function weekTouchesMonth(monday: string, month: string): boolean {
  return monthOf(monday) === month || monthOf(addDaysKey(monday, 6)) === month;
}

/** The instants bounding a month in Pacific time: [from, to). */
export function monthRange(month: string): { from: Date; to: Date } {
  return { from: ptToDate(firstOfMonth(month), 0), to: ptToDate(firstOfMonth(addMonths(month, 1)), 0) };
}

export type FocusKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown";

/**
 * Where an arrow key moves the roving focus. Day view moves by a day (left and right) or a week (up and
 * down); week view moves by a week (up and down only). `focus` is a date key in day view and a Monday in week view.
 */
export function moveFocus(focus: string, mode: GridMode, key: FocusKey): string {
  if (mode === "week") {
    if (key === "ArrowUp") return addDaysKey(focus, -7);
    if (key === "ArrowDown") return addDaysKey(focus, 7);
    return focus;
  }
  if (key === "ArrowLeft") return addDaysKey(focus, -1);
  if (key === "ArrowRight") return addDaysKey(focus, 1);
  return addDaysKey(focus, key === "ArrowUp" ? -7 : 7);
}

/** Focus after Page Up / Page Down: the same day of the other month (clamped), or its first week row. */
export function focusInMonth(focus: string, mode: GridMode, month: string): string {
  if (mode === "week") return monthGrid(month)[0].monday;
  const day = Math.min(Number(focus.slice(8)), daysInMonth(month));
  return `${month}-${String(day).padStart(2, "0")}`;
}

export type PlanDay = { date: string; color: string };

/**
 * One dot per day for the date picker: plans that aren't cancelled, one per Pacific day, in the colour of
 * the earliest plan that day.
 */
export function planDays(rows: { starts_at: string; color: string; status: string }[]): PlanDay[] {
  const byDay = new Map<string, { at: number; color: string }>();
  for (const r of rows) {
    if (r.status === "cancelled") continue;
    const at = new Date(r.starts_at);
    const date = ptDateKey(at);
    const prev = byDay.get(date);
    if (!prev || at.getTime() < prev.at) byDay.set(date, { at: at.getTime(), color: r.color });
  }
  return [...byDay].map(([date, v]) => ({ date, color: v.color })).sort((a, b) => a.date.localeCompare(b.date));
}
