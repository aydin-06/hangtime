import { rowToMin, type Block } from "./blocks";
import { GRID_END_MIN, GRID_START_MIN, SLOT_MIN, addDaysKey, ptDateKey, ptMinutes, ptToDate } from "./time";

// Pure logic behind the manual (dated) schedule grid.
//
// For one calendar day a member's time is a layered picture:
//   manual   busy times painted by hand for just this date   (editable)
//   imported busy times from a connected calendar             (read-only here)
//   weekly   the repeating weekly schedule                    (read-only here)
//   skips    "free at this time on this date" overrides of the weekly schedule
//
// Everything is measured in minutes after Pacific midnight (8:00 = 480, 24:00 = 1440).

/** Latest an overnight event may end, as minutes after its start day's midnight: 8 AM the next morning. */
export const MAX_OVERNIGHT_END = 1920;

export type Interval = { start: number; end: number };
export type ManualInterval = Interval & { label: string | null };
export type ImportedInterval = Interval & { label: string | null; calendar: string };
export type DayModel = { manual: ManualInterval[]; skips: Interval[] };

/** One Pacific day of a member's dated schedule, as sent to the manual grid. */
export type WeekDayData = {
  dateKey: string;
  manual: ManualInterval[];
  skips: Interval[];
  imported: ImportedInterval[];
  /** Minute (up to 1440) that an overnight event from the night before, or an early start, ends in the pre-08:00 hours. */
  tailEnd: number | null;
};

export type CellKind = "manual" | "imported" | "weekly" | "skipped" | "free";

export type CellInfo = {
  kind: CellKind;
  slotStart: number;
  slotEnd: number;
  manual?: ManualInterval;
  imported?: ImportedInterval;
  weekly?: Block;
};

export const overlaps = (i: Interval, from: number, to: number) => i.start < to && i.end > from;
export const covers = (list: Interval[], minute: number) =>
  list.some((i) => i.start <= minute && minute < i.end);

/** Sort and merge intervals that touch or overlap. The first non-empty label wins. */
export function mergeManual(list: ManualInterval[]): ManualInterval[] {
  const sorted = [...list].sort((a, b) => a.start - b.start || a.end - b.end);
  const out: ManualInterval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) {
      last.end = Math.max(last.end, i.end);
      last.label = last.label ?? i.label;
    } else {
      out.push({ ...i });
    }
  }
  return out;
}

export function mergeSkips(list: Interval[]): Interval[] {
  const sorted = [...list].sort((a, b) => a.start - b.start || a.end - b.end);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

/** Remove [from, to) from every interval, splitting any that straddle it. */
export function subtract<T extends Interval>(list: T[], from: number, to: number): T[] {
  const out: T[] = [];
  for (const i of list) {
    if (!overlaps(i, from, to)) {
      out.push(i);
      continue;
    }
    if (i.start < from) out.push({ ...i, end: from });
    if (i.end > to) out.push({ ...i, start: to });
  }
  return out;
}

export function cellInfo(
  day: DayModel,
  imported: ImportedInterval[],
  weeklyForDay: Block[],
  row: number,
): CellInfo {
  const slotStart = rowToMin(row);
  const slotEnd = slotStart + SLOT_MIN;
  const weekly = weeklyForDay.find((b) => b.start <= slotStart && slotStart < b.end);
  const skipped = !!weekly && covers(day.skips, slotStart);
  const manual = day.manual.find((i) => overlaps(i, slotStart, slotEnd));
  const imp = imported.find((i) => overlaps(i, slotStart, slotEnd));

  let kind: CellKind = "free";
  if (manual) kind = "manual";
  else if (imp) kind = "imported";
  else if (weekly && !skipped) kind = "weekly";
  else if (skipped) kind = "skipped";

  return { kind, slotStart, slotEnd, manual, imported: imp, weekly };
}

/** What a drag that starts on this cell does: paint, erase, or nothing (read-only). */
export function dragMode(kind: CellKind): "paint" | "erase" | "none" {
  if (kind === "manual" || kind === "weekly") return "erase";
  if (kind === "imported") return "none";
  return "paint"; // free or skipped
}

/** Paint one slot: add busy time to a free slot, or bring back a skipped weekly slot. */
export function paintCell(day: DayModel, info: CellInfo): DayModel {
  if (info.kind === "free") {
    return {
      ...day,
      manual: mergeManual([...day.manual, { start: info.slotStart, end: info.slotEnd, label: null }]),
    };
  }
  if (info.kind === "skipped") {
    return { ...day, skips: subtract(day.skips, info.slotStart, info.slotEnd) };
  }
  return day;
}

/**
 * Erase one slot: remove hand-painted busy time, and free a weekly slot for this
 * date only. Imported calendar events can't be erased here.
 */
export function eraseCell(day: DayModel, info: CellInfo): DayModel {
  if (info.kind !== "manual" && info.kind !== "weekly") return day;
  // Cutting an overnight event in two would leave a piece that starts after midnight,
  // which belongs to the next day's early hours. That tail is dropped.
  let next: DayModel = {
    ...day,
    manual: subtract(day.manual, info.slotStart, info.slotEnd).filter((i) => i.start < GRID_END_MIN),
  };
  const weeklyUnderneath = !!info.weekly && !covers(day.skips, info.slotStart);
  if (weeklyUnderneath) {
    next = { ...next, skips: mergeSkips([...next.skips, { start: info.slotStart, end: info.slotEnd }]) };
  }
  return next;
}

/** Skips that free every weekly block on a day (a holiday). */
export function skipAllWeekly(weeklyForDay: Block[]): Interval[] {
  return mergeSkips(weeklyForDay.map((b) => ({ start: b.start, end: b.end })));
}

/** Convert interval times to the JSON the replace_manual_day SQL function expects. */
export function toDayPayload(day: DayModel) {
  return {
    busy: day.manual.map((i) => ({ start_min: i.start, end_min: i.end, label: i.label })),
    skips: day.skips.map((i) => ({ start_min: i.start, end_min: i.end })),
  };
}

/**
 * The part of [startsAt, endsAt) that falls on one Pacific calendar day and inside
 * the 08:00-24:00 grid, as minutes after that day's midnight. Null when none of it does.
 * Uses wall-clock minutes, so it stays correct on 23- and 25-hour daylight-saving days.
 */
export function clipToDay(startsAt: Date, endsAt: Date, dateKey: string): Interval | null {
  const dayStart = ptToDate(dateKey, 0);
  const dayEnd = ptToDate(addDaysKey(dateKey, 1), 0);
  const s = startsAt > dayStart ? startsAt : dayStart;
  const e = endsAt < dayEnd ? endsAt : dayEnd;
  if (e <= s) return null;
  const startMin = s.getTime() === dayStart.getTime() ? 0 : ptMinutes(s);
  const endMin = e.getTime() === dayEnd.getTime() ? 1440 : ptMinutes(e);
  const start = Math.max(GRID_START_MIN, startMin);
  const end = Math.min(GRID_END_MIN, endMin);
  return end > start ? { start, end } : null;
}

/**
 * A hand-painted event as its start day sees it: wall-clock minutes after that day's
 * midnight, with the end allowed to run into the next morning (1440 = next midnight).
 * Returns null unless the event starts on `dateKey`.
 */
export function ownedManual(startsAt: Date, endsAt: Date, dateKey: string): Interval | null {
  if (ptDateKey(startsAt) !== dateKey) return null;
  const nextMidnight = ptToDate(addDaysKey(dateKey, 1), 0);
  const dayAfter = ptToDate(addDaysKey(dateKey, 2), 0);
  let end: number;
  if (endsAt <= nextMidnight) {
    end = endsAt.getTime() === nextMidnight.getTime() ? 1440 : ptMinutes(endsAt);
  } else if (endsAt <= dayAfter) {
    end = 1440 + (endsAt.getTime() === dayAfter.getTime() ? 1440 : ptMinutes(endsAt));
  } else {
    end = MAX_OVERNIGHT_END;
  }
  const start = ptMinutes(startsAt);
  end = Math.min(end, MAX_OVERNIGHT_END);
  return end > start ? { start, end } : null;
}

/**
 * Does something occupy the early hours (before the 08:00 grid) of this day? Returns the
 * minute it ends (up to 1440), for the little "until 2 AM" marker. A party that started
 * last night shows up here, since the grid itself starts at 08:00.
 */
export function earlyTail(startsAt: Date, endsAt: Date, dateKey: string): number | null {
  const dayStart = ptToDate(dateKey, 0);
  const dayEnd = ptToDate(addDaysKey(dateKey, 1), 0);
  const s = startsAt > dayStart ? startsAt : dayStart;
  const e = endsAt < dayEnd ? endsAt : dayEnd;
  if (e <= s) return null;
  const startMin = s.getTime() === dayStart.getTime() ? 0 : ptMinutes(s);
  if (startMin >= GRID_START_MIN) return null;
  return e.getTime() === dayEnd.getTime() ? 1440 : ptMinutes(e);
}
