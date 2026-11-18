import { describe, expect, it } from "vitest";
import { addMonths, daysInMonth, focusInMonth, monthGrid, monthOf, monthRange, monthTitle, mondayOf, moveFocus, planDays, weekTouchesMonth } from "@/lib/month-grid";

describe("month keys", () => {
  it("moves across year ends", () => {
    expect(addMonths("2026-11", 1)).toBe("2026-12");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-11", 14)).toBe("2028-01");
  });
  it("knows month lengths and titles", () => {
    expect(daysInMonth("2026-11")).toBe(30);
    expect(daysInMonth("2028-02")).toBe(29);
    expect(daysInMonth("2026-02")).toBe(28);
    expect(monthTitle("2026-11")).toBe("November 2026");
    expect(monthOf("2026-11-19")).toBe("2026-11");
  });
  it("bounds a month in Pacific time (DST-safe)", () => {
    const { from, to } = monthRange("2026-11");
    expect(from.toISOString()).toBe("2026-11-01T07:00:00.000Z"); // PDT until Nov 1, 2am
    expect(to.toISOString()).toBe("2026-12-01T08:00:00.000Z"); // PST
  });
});

describe("monthGrid", () => {
  it("lays out November 2026: blank cells before the 1st and after the 30th, Monday first", () => {
    const weeks = monthGrid("2026-11");
    expect(weeks).toHaveLength(6);
    // Nov 1, 2026 is a Sunday: six blanks, then the 1st.
    expect(weeks[0].cells).toEqual([null, null, null, null, null, null, "2026-11-01"]);
    expect(weeks[0].monday).toBe("2026-10-26"); // a row that begins in the previous month uses that Monday
    expect(weeks[1].monday).toBe("2026-11-02");
    expect(weeks[5].monday).toBe("2026-11-30");
    expect(weeks[5].cells).toEqual(["2026-11-30", null, null, null, null, null, null]);
  });
  it("has no days from other months and every day exactly once", () => {
    for (const month of ["2026-02", "2026-03", "2026-08", "2027-02", "2028-02"]) {
      const days = monthGrid(month).flatMap((w) => w.cells).filter((c): c is string => c !== null);
      expect(days).toHaveLength(daysInMonth(month));
      expect(new Set(days).size).toBe(days.length);
      expect(days.every((d) => monthOf(d) === month)).toBe(true);
    }
  });
  it("uses four rows for a February that starts on Monday", () => {
    // Feb 2027 starts on a Monday and has 28 days.
    expect(monthGrid("2027-02")).toHaveLength(4);
  });
  it("gives six rows when the month needs them", () => {
    // Aug 2026: Aug 1 is a Saturday, 31 days -> six weeks. Sep 2026 starts on a Tuesday -> five.
    expect(monthGrid("2026-08")).toHaveLength(6);
    expect(monthGrid("2026-09")).toHaveLength(5);
  });
});

describe("weeks and Mondays", () => {
  it("finds the Monday on or before a day", () => {
    expect(mondayOf("2026-11-19")).toBe("2026-11-16");
    expect(mondayOf("2026-11-16")).toBe("2026-11-16");
    expect(mondayOf("2026-11-22")).toBe("2026-11-16");
    expect(mondayOf("2026-11-01")).toBe("2026-10-26");
  });
  it("knows when a week touches a month", () => {
    expect(weekTouchesMonth("2026-10-26", "2026-11")).toBe(true);
    expect(weekTouchesMonth("2026-10-26", "2026-10")).toBe(true);
    expect(weekTouchesMonth("2026-10-19", "2026-11")).toBe(false);
    expect(weekTouchesMonth("2026-11-30", "2026-12")).toBe(true);
  });
});

describe("keyboard focus", () => {
  it("moves a day left and right and a week up and down in day view", () => {
    expect(moveFocus("2026-11-19", "day", "ArrowRight")).toBe("2026-11-20");
    expect(moveFocus("2026-11-19", "day", "ArrowLeft")).toBe("2026-11-18");
    expect(moveFocus("2026-11-19", "day", "ArrowDown")).toBe("2026-11-26");
    expect(moveFocus("2026-11-01", "day", "ArrowLeft")).toBe("2026-10-31");
  });
  it("moves a week up and down in week view, and ignores left and right", () => {
    expect(moveFocus("2026-11-16", "week", "ArrowDown")).toBe("2026-11-23");
    expect(moveFocus("2026-11-16", "week", "ArrowUp")).toBe("2026-11-09");
    expect(moveFocus("2026-11-16", "week", "ArrowLeft")).toBe("2026-11-16");
  });
  it("changes month with the same day (clamped), or the first week", () => {
    expect(focusInMonth("2026-01-31", "day", "2026-02")).toBe("2026-02-28");
    expect(focusInMonth("2026-11-19", "day", "2026-12")).toBe("2026-12-19");
    expect(focusInMonth("2026-11-16", "week", "2026-12")).toBe("2026-11-30");
  });
});

describe("planDays", () => {
  it("gives one dot per Pacific day, in the earliest plan's colour, skipping cancelled plans", () => {
    const days = planDays([
      { starts_at: "2026-11-19T04:00:00Z", color: "rose", status: "confirmed" }, // Nov 18, 8pm PST
      { starts_at: "2026-11-18T17:00:00Z", color: "blue", status: "proposed" }, // Nov 18, 9am PST: earliest that day
      { starts_at: "2026-11-20T20:00:00Z", color: "purple", status: "cancelled" },
      { starts_at: "2026-11-21T20:00:00Z", color: "brown", status: "confirmed" },
    ]);
    expect(days).toEqual([
      { date: "2026-11-18", color: "blue" },
      { date: "2026-11-21", color: "brown" },
    ]);
  });
  it("uses Pacific time, not UTC, for late-evening plans", () => {
    expect(planDays([{ starts_at: "2026-11-20T06:30:00Z", color: "rose", status: "confirmed" }])).toEqual([{ date: "2026-11-19", color: "rose" }]);
  });
});
