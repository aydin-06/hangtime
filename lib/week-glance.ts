import type { Block } from "@/lib/blocks";
import { mergeSkips, type Interval, type WeekDayData } from "@/lib/manual-week";
import { GRID_END_MIN, GRID_START_MIN } from "@/lib/time";

/** Cut an interval to the 8 AM to midnight grid; null if nothing is left. */
function clip(i: Interval): Interval | null {
  const start = Math.max(i.start, GRID_START_MIN);
  const end = Math.min(i.end, GRID_END_MIN);
  return end > start ? { start, end } : null;
}

/** Take `cut` out of `list`. */
function subtract(list: Interval[], cut: Interval[]): Interval[] {
  let out = list;
  for (const c of cut) {
    out = out.flatMap((i) => {
      if (c.end <= i.start || c.start >= i.end) return [i];
      const parts: Interval[] = [];
      if (c.start > i.start) parts.push({ start: i.start, end: c.start });
      if (c.end < i.end) parts.push({ start: c.end, end: i.end });
      return parts;
    });
  }
  return out;
}

/**
 * One member's busy time for a week, read-only, as the "This is your week" picture shows it: for each of the
 * seven days, the merged busy stretches between 8 AM and midnight. It layers the repeating weekly schedule
 * (minus any "free this time" skips for that date), hand-painted times and imported calendar events.
 */
export function glanceDays(days: WeekDayData[], weekly: Block[]): Interval[][] {
  return Array.from({ length: 7 }, (_, d) => {
    const day = days[d];
    const skips = day ? mergeSkips(day.skips) : [];
    const fromWeekly = subtract(
      weekly.filter((b) => b.day === d).map((b) => ({ start: b.start, end: b.end })),
      skips,
    );
    const fromDay: Interval[] = day
      ? [
          ...day.manual.map((m) => ({ start: m.start, end: m.end })),
          ...day.imported.map((m) => ({ start: m.start, end: m.end })),
          ...(day.tailEnd != null ? [{ start: 0, end: day.tailEnd }] : []),
        ]
      : [];
    return mergeSkips([...fromWeekly, ...fromDay].map(clip).filter((i): i is Interval => i !== null));
  });
}

/** How many busy stretches the picture shows. */
export function glanceCount(days: Interval[][]): number {
  return days.reduce((n, d) => n + d.length, 0);
}

/** "one busy time" or "14 busy times". */
export function busyTimesText(n: number): string {
  return n === 1 ? "one busy time" : `${n} busy times`;
}
