import { describe, expect, it } from "vitest";
import { busyTimesText, glanceCount, glanceDays } from "@/lib/week-glance";
import type { WeekDayData } from "@/lib/manual-week";

const day = (over: Partial<WeekDayData> = {}): WeekDayData => ({ dateKey: "2026-11-16", manual: [], skips: [], imported: [], tailEnd: null, ...over });
const empty = () => Array.from({ length: 7 }, () => day());

describe("glanceDays", () => {
  it("is empty for an empty week", () => {
    const g = glanceDays(empty(), []);
    expect(g).toHaveLength(7);
    expect(glanceCount(g)).toBe(0);
  });
  it("draws the weekly schedule on its day", () => {
    const g = glanceDays(empty(), [{ day: 2, start: 600, end: 660, label: null }]);
    expect(g[2]).toEqual([{ start: 600, end: 660 }]);
    expect(g[1]).toEqual([]);
  });
  it("merges overlapping weekly, painted and imported times into one stretch", () => {
    const days = empty();
    days[0] = day({ manual: [{ start: 630, end: 720, label: null }], imported: [{ start: 900, end: 960, label: "Class", calendar: "Classes" }] });
    const g = glanceDays(days, [{ day: 0, start: 600, end: 660, label: null }]);
    expect(g[0]).toEqual([
      { start: 600, end: 720 },
      { start: 900, end: 960 },
    ]);
    expect(glanceCount(g)).toBe(2);
  });
  it("takes out times marked free on that date", () => {
    const days = empty();
    days[1] = day({ skips: [{ start: 600, end: 630 }] });
    const g = glanceDays(days, [{ day: 1, start: 540, end: 660, label: null }]);
    expect(g[1]).toEqual([
      { start: 540, end: 600 },
      { start: 630, end: 660 },
    ]);
  });
  it("cuts overnight events at midnight and early ones at 8 AM", () => {
    const days = empty();
    days[3] = day({ manual: [{ start: 1380, end: 1800, label: null }], tailEnd: 540 });
    const g = glanceDays(days, []);
    expect(g[3]).toEqual([{ start: 480, end: 540 }, { start: 1380, end: 1440 }]);
  });
});

describe("busyTimesText", () => {
  it("says one busy time for one", () => {
    expect(busyTimesText(1)).toBe("one busy time");
    expect(busyTimesText(14)).toBe("14 busy times");
    expect(busyTimesText(0)).toBe("0 busy times");
  });
});
