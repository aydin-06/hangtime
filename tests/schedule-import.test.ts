import { describe, expect, it } from "vitest";
import type { Block } from "@/lib/blocks";
import type { ReadBlock } from "@/lib/schedule-from-image";
import {
  END_OPTIONS, MAX_UPLOAD_BYTES, SIZE_STEPS, START_OPTIONS, approveText, byDayThenStart, canChooseWeek, dateOfDay, defaultWeek, fitWithin, foundText,
  isHeic, isReadablePicture, mergeKeepingExisting, mergeWeekly, outsideWarning, prepareDrafts, previewLayers, roundEnd, roundStart, splitForSave,
  withEnd, withStart, type Draft,
} from "@/lib/schedule-import";

const rb = (day: number, start: string, end: string, label: string | null = null, looksOneOff = false): ReadBlock => ({ day, start, end, label, looksOneOff });
const ids = () => { let n = 0; return () => `x${++n}`; };

describe("rounding", () => {
  it("rounds starts down and ends up to the nearest 30 minutes", () => {
    expect(roundStart(10 * 60 + 10)).toBe(10 * 60);
    expect(roundStart(10 * 60 + 30)).toBe(10 * 60 + 30);
    expect(roundEnd(11 * 60 + 20)).toBe(11 * 60 + 30);
    expect(roundEnd(11 * 60 + 30)).toBe(11 * 60 + 30);
    expect(roundEnd(11 * 60 + 31)).toBe(12 * 60);
  });
});

describe("prepareDrafts", () => {
  it("rounds 10:30-11:20 to 10:30-11:30 and 9:10-9:50 to 9:00-10:00", () => {
    const { drafts } = prepareDrafts([rb(0, "10:30", "11:20"), rb(1, "09:10", "09:50")], ids());
    expect(drafts.map((d) => [d.day, d.start, d.end])).toEqual([[0, 630, 690], [1, 540, 600]]);
  });
  it("clips to 8 AM and midnight and drops what ends up empty, with a warning", () => {
    const r = prepareDrafts([rb(0, "06:00", "09:00", "early"), rb(1, "05:00", "07:30", "gone"), rb(2, "23:00", "24:00", "late"), rb(3, "22:00", "24:00", "clip")], ids());
    expect(r.drafts.map((d) => [d.label, d.start, d.end])).toEqual([["early", 480, 540], ["late", 1380, 1440], ["clip", 1320, 1440]]);
    expect(r.outside).toBe(1);
    expect(r.warnings).toEqual(["1 event outside 8 AM to midnight was left out."]);
  });
  it("drops blocks that start at midnight's end, and counts several", () => {
    const r = prepareDrafts([rb(0, "05:00", "07:59", "a"), rb(1, "00:30", "02:00", "b"), rb(2, "10:00", "11:00", "ok")], ids());
    expect(r.outside).toBe(2);
    expect(r.warnings).toEqual(["2 events outside 8 AM to midnight were left out."]);
    expect(r.drafts).toHaveLength(1);
  });
  it("has no warning when nothing was left out", () => {
    expect(prepareDrafts([rb(0, "10:00", "11:00")], ids()).warnings).toEqual([]);
  });
  it("merges same-day blocks with the same label that touch or overlap", () => {
    const r = prepareDrafts([rb(0, "10:00", "11:00", "Gym"), rb(0, "11:00", "12:00", "Gym"), rb(0, "11:30", "12:30", "gym ")], ids());
    expect(r.drafts.map((d) => [d.label, d.start, d.end])).toEqual([["Gym", 600, 750]]);
  });
  it("keeps blocks with different labels, or on different days, apart", () => {
    const r = prepareDrafts([rb(0, "10:00", "11:00", "Gym"), rb(0, "11:00", "12:00", "Yoga"), rb(1, "10:00", "11:00", "Gym")], ids());
    expect(r.drafts).toHaveLength(3);
  });
  it("merges two unlabelled blocks that touch (same label: none)", () => {
    expect(prepareDrafts([rb(2, "09:00", "10:00"), rb(2, "10:00", "11:00")], ids()).drafts).toHaveLength(1);
  });
  it("sorts by day then start, starts every block as weekly, and keeps Claude's one-off hint without acting on it", () => {
    const r = prepareDrafts([rb(3, "09:00", "10:00", "d", true), rb(0, "13:00", "14:00", "b"), rb(0, "09:00", "10:00", "a")], ids());
    expect(r.drafts.map((d) => d.label)).toEqual(["a", "b", "d"]);
    expect(r.drafts.every((d) => d.oneOff === false)).toBe(true);
    expect(r.drafts.find((d) => d.label === "d")?.looksOneOff).toBe(true);
  });
  it("a merged block looks one-off only if every part did", () => {
    expect(prepareDrafts([rb(0, "10:00", "11:00", "x", true), rb(0, "11:00", "12:00", "x", false)], ids()).drafts[0].looksOneOff).toBe(false);
    expect(prepareDrafts([rb(0, "10:00", "11:00", "x", true), rb(0, "11:00", "12:00", "x", true)], ids()).drafts[0].looksOneOff).toBe(true);
  });
  it("gives each draft its own id", () => {
    const r = prepareDrafts([rb(0, "10:00", "11:00", "a"), rb(1, "10:00", "11:00", "b")], ids());
    expect(new Set(r.drafts.map((d) => d.id)).size).toBe(2);
  });
  it("words the left-out warning", () => {
    expect(outsideWarning(1)).toBe("1 event outside 8 AM to midnight was left out.");
    expect(outsideWarning(3)).toBe("3 events outside 8 AM to midnight were left out.");
  });
});

describe("editing times", () => {
  const d: Draft = { id: "a", day: 0, start: 600, end: 660, label: null, oneOff: false, looksOneOff: false };
  it("offers only 30-minute steps inside 8 AM to midnight", () => {
    expect(START_OPTIONS[0]).toBe(480);
    expect(START_OPTIONS[START_OPTIONS.length - 1]).toBe(1410);
    expect(END_OPTIONS[0]).toBe(510);
    expect(END_OPTIONS[END_OPTIONS.length - 1]).toBe(1440);
    expect(START_OPTIONS.every((m) => m % 30 === 0)).toBe(true);
  });
  it("moving the start past the end pushes the end out; otherwise leaves it", () => {
    expect(withStart(d, 540)).toMatchObject({ start: 540, end: 660 });
    expect(withStart(d, 720)).toMatchObject({ start: 720, end: 750 });
  });
  it("moving the end before the start pulls the start back", () => {
    expect(withEnd(d, 630)).toMatchObject({ start: 600, end: 630 });
    expect(withEnd(d, 570)).toMatchObject({ start: 540, end: 570 });
  });
  it("sorts by day then start", () => {
    const list = [{ ...d, id: "1", day: 2 }, { ...d, id: "2", day: 0, start: 720, end: 780 }, { ...d, id: "3", day: 0 }];
    expect([...list].sort(byDayThenStart).map((x) => x.id)).toEqual(["3", "2", "1"]);
  });
  it("words the summary and the button", () => {
    expect(foundText(14)).toBe("Found 14 busy times");
    expect(foundText(1)).toBe("Found 1 busy time");
    expect(approveText(14)).toBe("Approve all (14)");
  });
});

describe("weeks", () => {
  const THIS = "2026-11-16";
  it("defaults to the week the picture shows unless it is in the past", () => {
    expect(defaultWeek("2026-11-23", THIS)).toBe("2026-11-23");
    expect(defaultWeek("2026-11-16", THIS)).toBe("2026-11-16");
    expect(defaultWeek("2026-11-09", THIS)).toBe(THIS);
    expect(defaultWeek(null, THIS)).toBe(THIS);
  });
  it("doesn't allow past weeks", () => {
    expect(canChooseWeek("2026-11-09", THIS)).toBe(false);
    expect(canChooseWeek("2026-11-16", THIS)).toBe(true);
    expect(canChooseWeek("2026-11-23", THIS)).toBe(true);
  });
  it("finds the date of a weekday in a week", () => {
    expect(dateOfDay("2026-11-16", 0)).toBe("2026-11-16");
    expect(dateOfDay("2026-11-16", 6)).toBe("2026-11-22");
    expect(dateOfDay("2026-12-28", 4)).toBe("2027-01-01");
  });
});

describe("mergeKeepingExisting", () => {
  const t = (start: number, end: number, label: string | null) => ({ start, end, label });
  it("joins overlapping times into one block that keeps the existing label", () => {
    expect(mergeKeepingExisting([t(600, 660, "CS 106B")], [t(630, 720, "Lecture")])).toEqual([t(600, 720, "CS 106B")]);
    expect(mergeKeepingExisting([t(630, 720, "Mine")], [t(600, 660, "Theirs")])).toEqual([t(600, 720, "Mine")]); // even when the new one starts first
  });
  it("uses the incoming label only when no existing block in the group has one", () => {
    expect(mergeKeepingExisting([t(600, 660, null)], [t(600, 700, "Lab")])).toEqual([t(600, 700, "Lab")]);
  });
  it("leaves times that don't overlap as they are", () => {
    expect(mergeKeepingExisting([t(600, 660, "a")], [t(720, 780, "b")])).toEqual([t(600, 660, "a"), t(720, 780, "b")]);
  });
  it("joins times that only touch when the labels match, and keeps them apart otherwise", () => {
    expect(mergeKeepingExisting([t(600, 660, "Gym")], [t(660, 720, "gym")])).toEqual([t(600, 720, "Gym")]);
    expect(mergeKeepingExisting([t(600, 660, "Gym")], [t(660, 720, "Yoga")])).toEqual([t(600, 660, "Gym"), t(660, 720, "Yoga")]);
  });
  it("joins a chain of overlaps into one block with the first existing label", () => {
    // A(600-660) overlaps B(650-700), which overlaps the unlabelled 690-910, which overlaps C(900-960)
    const out = mergeKeepingExisting([t(600, 660, "A"), t(900, 960, "C")], [t(650, 700, "B"), t(690, 910, null)]);
    expect(out).toEqual([t(600, 960, "A")]);
  });
  it("is just the existing times when nothing is added, and just the new ones when nothing exists", () => {
    expect(mergeKeepingExisting([t(600, 660, "a")], [])).toEqual([t(600, 660, "a")]);
    expect(mergeKeepingExisting([], [t(600, 660, "a"), t(630, 700, "b")])).toEqual([t(600, 700, "a")]);
  });
});

describe("mergeWeekly", () => {
  const b = (day: number, start: number, end: number, label: string | null = null): Block => ({ day, start, end, label });
  const existing = [b(0, 600, 660, "CS 106B"), b(2, 600, 660, "CS 106B"), b(4, 900, 960, "Gym")];
  it("adding touches only the weekdays that have new blocks, and deletes nothing", () => {
    const r = mergeWeekly(existing, [b(1, 780, 870, "MATH 51"), b(0, 900, 960, "Section")], false);
    expect(r.days).toEqual([0, 1]);
    expect(r.blocks).toEqual([b(0, 600, 660, "CS 106B"), b(0, 900, 960, "Section"), b(1, 780, 870, "MATH 51")]);
    // Wednesday and Friday are untouched: they are not in `days`, so they are not replaced
    expect(r.days.includes(2) || r.days.includes(4)).toBe(false);
  });
  it("adding merges an overlap with the existing block and keeps its label", () => {
    const r = mergeWeekly(existing, [b(0, 630, 720, "Lecture")], false);
    expect(r.blocks).toEqual([b(0, 600, 720, "CS 106B")]);
  });
  it("replacing replaces all seven weekdays with only the new blocks", () => {
    const r = mergeWeekly(existing, [b(1, 780, 870, "MATH 51")], true);
    expect(r.days).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(r.blocks).toEqual([b(1, 780, 870, "MATH 51")]);
  });
  it("replacing with no weekly blocks clears the week", () => {
    expect(mergeWeekly(existing, [], true)).toEqual({ days: [0, 1, 2, 3, 4, 5, 6], blocks: [] });
  });
  it("adding no weekly blocks changes nothing", () => {
    expect(mergeWeekly(existing, [], false)).toEqual({ days: [], blocks: [] });
  });
});

describe("splitForSave", () => {
  const d = (id: string, day: number, start: number, end: number, oneOff: boolean, label: string | null = null): Draft => ({ id, day, start, end, label, oneOff, looksOneOff: false });
  it("sends weekly blocks as weekly and just-this-week blocks to dates in the chosen week", () => {
    const r = splitForSave([d("1", 0, 600, 660, false, "Class"), d("2", 3, 1140, 1260, true, "Dinner"), d("3", 3, 1290, 1320, true, "Call")], "2026-11-23");
    expect(r.weekly).toEqual([{ day: 0, start: 600, end: 660, label: "Class" }]);
    expect(r.dated).toEqual([{ date: "2026-11-26", items: [{ start: 1140, end: 1260, label: "Dinner" }, { start: 1290, end: 1320, label: "Call" }] }]);
  });
  it("is all weekly, or all dated, as chosen", () => {
    expect(splitForSave([d("1", 0, 600, 660, false)], "2026-11-16").dated).toEqual([]);
    expect(splitForSave([d("1", 0, 600, 660, true)], "2026-11-16").weekly).toEqual([]);
  });
});

describe("previewLayers", () => {
  it("separates the current schedule, new weekly blocks and just-this-week blocks", () => {
    const cur: Block[] = [{ day: 0, start: 600, end: 660, label: null }];
    const drafts: Draft[] = [
      { id: "1", day: 1, start: 600, end: 660, label: null, oneOff: false, looksOneOff: false },
      { id: "2", day: 2, start: 600, end: 660, label: null, oneOff: true, looksOneOff: true },
    ];
    const r = previewLayers(cur, drafts);
    expect(r.current).toEqual(cur);
    expect(r.weekly.map((b) => b.day)).toEqual([1]);
    expect(r.oneOff.map((b) => b.day)).toEqual([2]);
  });
});

describe("the picture", () => {
  it("scales the long edge down to 2,000 px and never up", () => {
    expect(fitWithin(4000, 3000)).toEqual({ w: 2000, h: 1500 });
    expect(fitWithin(1170, 2532)).toEqual({ w: 924, h: 2000 });
    expect(fitWithin(800, 600)).toEqual({ w: 800, h: 600 });
  });
  it("starts at 2,000 px and 85% quality, then tries smaller and lower", () => {
    expect(SIZE_STEPS[0]).toEqual({ scale: 1, quality: 0.85 });
    for (let i = 1; i < SIZE_STEPS.length; i++) {
      expect(SIZE_STEPS[i].scale * SIZE_STEPS[i].quality).toBeLessThan(SIZE_STEPS[i - 1].scale * SIZE_STEPS[i - 1].quality + 1e-9);
    }
  });
  it("keeps the upload under Vercel's 4.5 MB request limit once base64 adds a third", () => {
    expect(Math.ceil((MAX_UPLOAD_BYTES * 4) / 3)).toBeLessThan(4.5 * 1024 * 1024);
  });
  it("accepts PNG, JPEG, WebP and HEIC, refuses the rest", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp", "image/heic", "image/heif"]) expect(isReadablePicture({ type, name: "a" })).toBe(true);
    for (const type of ["image/gif", "application/pdf", "video/mp4", "text/plain"]) expect(isReadablePicture({ type, name: "a" })).toBe(false);
  });
  it("recognises a picture by its name when the browser gives no type (HEIC often has none)", () => {
    expect(isReadablePicture({ type: "", name: "IMG_1234.HEIC" })).toBe(true);
    expect(isReadablePicture({ type: "", name: "shot.png" })).toBe(true);
    expect(isReadablePicture({ type: "", name: "notes.pdf" })).toBe(false);
    expect(isHeic({ type: "", name: "IMG_1.heic" })).toBe(true);
    expect(isHeic({ type: "image/heif", name: "x" })).toBe(true);
    expect(isHeic({ type: "image/png", name: "x.png" })).toBe(false);
  });
});

import { partialSaveMessage } from "@/lib/schedule-import";

describe("partialSaveMessage", () => {
  const fmt = (d: string) => `D${d.slice(8)}`;
  it("says what was saved and what wasn't", () => {
    expect(partialSaveMessage({ weekly: true, dates: ["2026-11-23"] }, "2026-11-24", fmt)).toBe(
      "Saved your weekly schedule, D23, but couldn't save D24. Everything else is unchanged; check your schedule and try again.",
    );
    expect(partialSaveMessage({ weekly: false, dates: ["2026-11-23", "2026-11-24"] }, "2026-11-25", fmt)).toContain("Saved D23, D24, but couldn't save D25.");
  });
  it("says nothing was changed when the first step failed", () => {
    expect(partialSaveMessage({ weekly: false, dates: [] }, "2026-11-23", fmt)).toBe("Couldn't save D23. Nothing was changed. Try again.");
  });
});
