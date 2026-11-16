import { describe, expect, it } from "vitest";
import {
  cellInfo,
  dragMode,
  eraseCell,
  mergeManual,
  paintCell,
  skipAllWeekly,
  subtract,
  toDayPayload,
  type DayModel,
  type ImportedInterval,
} from "@/lib/manual-week";
import type { Block } from "@/lib/blocks";
import { clipToDay, earlyTail, ownedManual, MAX_OVERNIGHT_END } from "@/lib/manual-week";
import { ptToDate } from "@/lib/time";

// Row r covers [480 + 30r, 510 + 30r): row 0 = 8:00, row 2 = 9:00, row 3 = 9:30.
const empty: DayModel = { manual: [], skips: [] };
const weekly: Block[] = [{ day: 0, start: 540, end: 600, label: "Class" }]; // 9:00-10:00
const noImports: ImportedInterval[] = [];

const apply = (
  day: DayModel,
  rows: number[],
  fn: typeof paintCell,
  imported: ImportedInterval[] = noImports,
  w: Block[] = weekly,
) => rows.reduce((d, r) => fn(d, cellInfo(d, imported, w, r)), day);

describe("cellInfo", () => {
  it("is free on an empty day", () => {
    expect(cellInfo(empty, noImports, [], 4).kind).toBe("free");
  });

  it("recognises weekly busy and a skipped weekly slot", () => {
    expect(cellInfo(empty, noImports, weekly, 2).kind).toBe("weekly"); // 9:00
    const skipped: DayModel = { manual: [], skips: [{ start: 540, end: 570 }] };
    expect(cellInfo(skipped, noImports, weekly, 2).kind).toBe("skipped");
    expect(cellInfo(skipped, noImports, weekly, 3).kind).toBe("weekly"); // 9:30 still busy
  });

  it("gives manual priority over imported over weekly", () => {
    const imp: ImportedInterval[] = [{ start: 540, end: 600, label: "Lab", calendar: "Google" }];
    expect(cellInfo(empty, imp, weekly, 2).kind).toBe("imported");
    const manual: DayModel = { manual: [{ start: 540, end: 570, label: null }], skips: [] };
    expect(cellInfo(manual, imp, weekly, 2).kind).toBe("manual");
  });

  it("treats an off-grid manual time as covering every slot it touches", () => {
    const d: DayModel = { manual: [{ start: 550, end: 580, label: null }], skips: [] }; // 9:10-9:40
    expect(cellInfo(d, noImports, [], 2).kind).toBe("manual"); // 9:00 slot
    expect(cellInfo(d, noImports, [], 3).kind).toBe("manual"); // 9:30 slot
    expect(cellInfo(d, noImports, [], 4).kind).toBe("free"); // 10:00 slot
  });
});

describe("dragMode", () => {
  it("paints from free/skipped, erases from manual/weekly, ignores imported", () => {
    expect(dragMode("free")).toBe("paint");
    expect(dragMode("skipped")).toBe("paint");
    expect(dragMode("manual")).toBe("erase");
    expect(dragMode("weekly")).toBe("erase");
    expect(dragMode("imported")).toBe("none");
  });
});

describe("painting", () => {
  it("adds hand-painted busy time and merges neighbouring slots", () => {
    const d = apply(empty, [8, 9, 10], paintCell, noImports, []);
    expect(d.manual).toEqual([{ start: 720, end: 810, label: null }]); // 12:00-13:30
  });

  it("keeps separate runs separate", () => {
    const d = apply(empty, [0, 1, 5], paintCell, noImports, []);
    expect(d.manual.map((m) => [m.start, m.end])).toEqual([[480, 540], [630, 660]]);
  });

  it("does nothing on weekly, manual or imported cells", () => {
    const imp: ImportedInterval[] = [{ start: 600, end: 660, label: null, calendar: "x" }];
    expect(apply(empty, [2], paintCell)).toEqual(empty); // weekly
    expect(apply(empty, [4], paintCell, imp)).toEqual(empty); // imported
  });

  it("brings back a skipped weekly slot instead of adding manual time", () => {
    const skipped: DayModel = { manual: [], skips: [{ start: 540, end: 600 }] };
    const d = apply(skipped, [2], paintCell);
    expect(d.skips).toEqual([{ start: 570, end: 600 }]);
    expect(d.manual).toEqual([]);
  });
});

describe("erasing", () => {
  it("removes hand-painted time and splits a run in the middle", () => {
    const d0: DayModel = { manual: [{ start: 720, end: 840, label: "Study" }], skips: [] }; // 12-14
    const d = apply(d0, [8], eraseCell, noImports, []); // 12:00 slot is row 8; erase the first slot
    expect(d.manual).toEqual([{ start: 750, end: 840, label: "Study" }]);
    const mid = apply(d0, [9], eraseCell, noImports, []); // 12:30 slot
    expect(mid.manual).toEqual([
      { start: 720, end: 750, label: "Study" },
      { start: 780, end: 840, label: "Study" },
    ]);
  });

  it("frees a weekly slot for this date only, by adding a skip", () => {
    const d = apply(empty, [2], eraseCell);
    expect(d.skips).toEqual([{ start: 540, end: 570 }]);
    expect(d.manual).toEqual([]);
  });

  it("erasing hand-painted time that sits on top of a weekly slot frees both", () => {
    const d0: DayModel = { manual: [{ start: 540, end: 570, label: null }], skips: [] };
    const d = apply(d0, [2], eraseCell);
    expect(d.manual).toEqual([]);
    expect(d.skips).toEqual([{ start: 540, end: 570 }]);
  });

  it("merges neighbouring skips as you drag", () => {
    const d = apply(empty, [2, 3], eraseCell);
    expect(d.skips).toEqual([{ start: 540, end: 600 }]);
  });

  it("leaves imported calendar events alone", () => {
    const imp: ImportedInterval[] = [{ start: 600, end: 660, label: null, calendar: "x" }];
    expect(apply(empty, [4], eraseCell, imp)).toEqual(empty);
  });

  it("trims an off-grid time without disturbing the rest", () => {
    const d0: DayModel = { manual: [{ start: 550, end: 580, label: null }], skips: [] }; // 9:10-9:40
    const d = apply(d0, [3], eraseCell, noImports, []); // erase 9:30-10:00 slot
    expect(d.manual).toEqual([{ start: 550, end: 570, label: null }]);
  });
});

describe("helpers", () => {
  it("subtract handles no overlap, exact cover and straddling", () => {
    const l = [{ start: 100, end: 200 }];
    expect(subtract(l, 300, 400)).toEqual(l);
    expect(subtract(l, 100, 200)).toEqual([]);
    expect(subtract(l, 150, 160)).toEqual([{ start: 100, end: 150 }, { start: 160, end: 200 }]);
  });

  it("mergeManual keeps the first label when merging", () => {
    const m = mergeManual([
      { start: 0, end: 30, label: null },
      { start: 30, end: 60, label: "Gym" },
    ]);
    expect(m).toEqual([{ start: 0, end: 60, label: "Gym" }]);
  });

  it("skipAllWeekly covers every weekly block of the day", () => {
    const blocks: Block[] = [
      { day: 2, start: 540, end: 600, label: null },
      { day: 2, start: 600, end: 660, label: null },
      { day: 2, start: 900, end: 960, label: null },
    ];
    expect(skipAllWeekly(blocks)).toEqual([{ start: 540, end: 660 }, { start: 900, end: 960 }]);
  });

  it("builds the payload the database function expects", () => {
    const p = toDayPayload({ manual: [{ start: 540, end: 600, label: "Dentist" }], skips: [{ start: 600, end: 630 }] });
    expect(p).toEqual({
      busy: [{ start_min: 540, end_min: 600, label: "Dentist" }],
      skips: [{ start_min: 600, end_min: 630 }],
    });
  });
});

describe("clipToDay", () => {
  it("returns an event inside the day as wall-clock minutes", () => {
    expect(clipToDay(ptToDate("2026-11-16", 600), ptToDate("2026-11-16", 660), "2026-11-16")).toEqual({ start: 600, end: 660 });
  });

  it("splits an event that crosses midnight across both days", () => {
    const start = ptToDate("2026-11-16", 22 * 60);
    const end = ptToDate("2026-11-17", 2 * 60);
    expect(clipToDay(start, end, "2026-11-16")).toEqual({ start: 1320, end: 1440 });
    expect(clipToDay(start, end, "2026-11-17")).toBeNull(); // 00:00-02:00 is before the 08:00 grid
  });

  it("clips to the 08:00 start of the grid", () => {
    expect(clipToDay(ptToDate("2026-11-16", 360), ptToDate("2026-11-16", 540), "2026-11-16")).toEqual({ start: 480, end: 540 });
  });

  it("ignores events on other days", () => {
    expect(clipToDay(ptToDate("2026-11-16", 600), ptToDate("2026-11-16", 660), "2026-11-17")).toBeNull();
  });

  it("stays correct on the 25-hour fall-back day (2026-11-01)", () => {
    expect(clipToDay(ptToDate("2026-11-01", 600), ptToDate("2026-11-01", 720), "2026-11-01")).toEqual({ start: 600, end: 720 });
    expect(clipToDay(ptToDate("2026-11-01", 1380), ptToDate("2026-11-02", 60), "2026-11-01")).toEqual({ start: 1380, end: 1440 });
  });

  it("stays correct on the 23-hour spring-forward day (2026-03-08)", () => {
    expect(clipToDay(ptToDate("2026-03-08", 600), ptToDate("2026-03-08", 720), "2026-03-08")).toEqual({ start: 600, end: 720 });
  });
});

describe("overnight events (a party 10 PM to 2 AM)", () => {
  const start = ptToDate("2026-11-20", 22 * 60); // Fri 10 PM
  const end = ptToDate("2026-11-21", 2 * 60); // Sat 2 AM

  it("is owned by the day it starts on and keeps its real end", () => {
    expect(ownedManual(start, end, "2026-11-20")).toEqual({ start: 1320, end: 1560 });
    expect(ownedManual(start, end, "2026-11-21")).toBeNull();
  });

  it("shows up in the next day's early hours, ending at 2 AM", () => {
    expect(earlyTail(start, end, "2026-11-21")).toBe(120);
    expect(earlyTail(start, end, "2026-11-20")).toBeNull();
    expect(earlyTail(start, end, "2026-11-22")).toBeNull();
  });

  it("an event ending exactly at midnight is 1440, not overnight", () => {
    expect(ownedManual(ptToDate("2026-11-20", 1260), ptToDate("2026-11-21", 0), "2026-11-20")).toEqual({ start: 1260, end: 1440 });
    expect(earlyTail(ptToDate("2026-11-20", 1260), ptToDate("2026-11-21", 0), "2026-11-21")).toBeNull();
  });

  it("caps very long events at 8 AM the next morning", () => {
    expect(ownedManual(start, ptToDate("2026-11-22", 600), "2026-11-20")?.end).toBe(MAX_OVERNIGHT_END);
  });

  it("stays right across the fall-back night (2026-11-01 has 25 hours)", () => {
    const s = ptToDate("2026-10-31", 22 * 60);
    const e = ptToDate("2026-11-01", 2 * 60);
    expect(ownedManual(s, e, "2026-10-31")).toEqual({ start: 1320, end: 1560 });
    expect(earlyTail(s, e, "2026-11-01")).toBe(120);
  });

  it("an overnight interval paints, merges and covers the grid's last slots", () => {
    const day: DayModel = { manual: [{ start: 1320, end: 1560, label: "Party" }], skips: [] };
    // 22:00 slot is row 28; 23:30 slot is row 31. Both are busy.
    expect(cellInfo(day, noImports, [], 28).kind).toBe("manual");
    expect(cellInfo(day, noImports, [], 31).kind).toBe("manual");
    // Painting the slot before extends it and keeps the 2 AM end.
    const painted = paintCell(day, cellInfo(day, noImports, [], 27)); // 21:30
    expect(painted.manual).toEqual([{ start: 1290, end: 1560, label: "Party" }]);
  });

  it("erasing a slot in the middle splits it; both pieces keep their real times", () => {
    const day: DayModel = { manual: [{ start: 1320, end: 1560, label: "Party" }], skips: [] };
    const out = eraseCell(day, cellInfo(day, noImports, [], 30)); // 23:00 slot
    expect(out.manual).toEqual([
      { start: 1320, end: 1380, label: "Party" }, // 10:00-11:00 PM
      { start: 1410, end: 1560, label: "Party" }, // 11:30 PM-2:00 AM, still starts inside the grid
    ]);
  });

  it("erasing the last evening slot leaves only a trimmed start, not an orphan after midnight", () => {
    const day: DayModel = { manual: [{ start: 1320, end: 1560, label: null }], skips: [] };
    const out = eraseCell(day, cellInfo(day, noImports, [], 31)); // 23:30 slot
    expect(out.manual).toEqual([{ start: 1320, end: 1410, label: null }]);
  });
});
