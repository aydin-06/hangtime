import { describe, expect, it } from "vitest";
import {
  canEditExpense,
  canMarkPaid,
  defaultSpentOn,
  ledgerRows,
  positionOf,
  positionText,
  settleUpMessage,
  splitGroups,
  splitSummary,
  totalSpent,
  viewerFirst,
  yourShare,
  type Expense,
  type Payment,
} from "@/lib/trips/costs";

const exp = (over: Partial<Expense> = {}): Expense => ({
  id: "e1",
  description: "Cabin",
  amountCents: 42000,
  paidBy: "max",
  spentOn: "2027-01-08",
  createdBy: "max",
  createdAt: "2026-12-01T10:00:00Z",
  shares: [{ userId: "max", shareCents: 21000 }, { userId: "jo", shareCents: 21000 }],
  ...over,
});
const pay = (over: Partial<Payment> = {}): Payment => ({ id: "p1", from: "jo", to: "max", cents: 5000, createdBy: "jo", createdAt: "2026-12-05T10:00:00Z", ...over });

describe("position", () => {
  const b = new Map([["max", 12000], ["jo", -6420], ["sam", 0]]);
  it("says owed, owe or square", () => {
    expect(positionOf(b, "max")).toEqual({ state: "owed", cents: 12000 });
    expect(positionOf(b, "jo")).toEqual({ state: "owe", cents: 6420 });
    expect(positionOf(b, "sam")).toEqual({ state: "square", cents: 0 });
    expect(positionOf(b, "nobody")).toEqual({ state: "square", cents: 0 });
  });
  it("words it for the pill", () => {
    expect(positionText({ state: "owed", cents: 12000 }, "USD")).toBe("You're owed $120.00");
    expect(positionText({ state: "owe", cents: 6420 }, "USD")).toBe("You owe $64.20");
    expect(positionText({ state: "square", cents: 0 }, "USD")).toBe("You're all square");
  });
});

describe("expenses", () => {
  it("totals what was spent", () => {
    expect(totalSpent([exp(), exp({ id: "e2", amountCents: 1234 })])).toBe(43234);
    expect(totalSpent([])).toBe(0);
  });
  it("finds the viewer's share, or null when they are not in it", () => {
    expect(yourShare(exp(), "jo")).toBe(21000);
    expect(yourShare(exp(), "sam")).toBeNull();
  });
  it("lets who added it, who paid, and planners edit", () => {
    const e = exp({ createdBy: "kai", paidBy: "max" });
    expect(canEditExpense(e, "kai", false)).toBe(true);
    expect(canEditExpense(e, "max", false)).toBe(true);
    expect(canEditExpense(e, "jo", false)).toBe(false);
    expect(canEditExpense(e, "jo", true)).toBe(true);
    expect(canEditExpense(exp({ createdBy: null, paidBy: "max" }), "jo", false)).toBe(false);
  });
  it("lets the two people and planners mark a payment paid", () => {
    expect(canMarkPaid({ from: "jo", to: "max" }, "jo", false)).toBe(true);
    expect(canMarkPaid({ from: "jo", to: "max" }, "max", false)).toBe(true);
    expect(canMarkPaid({ from: "jo", to: "max" }, "sam", false)).toBe(false);
    expect(canMarkPaid({ from: "jo", to: "max" }, "sam", true)).toBe(true);
  });
});

describe("settle-up display", () => {
  it("puts the viewer's own payments first and keeps the rest in order", () => {
    const t = [
      { from: "a", to: "b", cents: 1 },
      { from: "c", to: "me", cents: 2 },
      { from: "d", to: "e", cents: 3 },
      { from: "me", to: "f", cents: 4 },
    ];
    expect(viewerFirst(t, "me").map((x) => x.cents)).toEqual([2, 4, 1, 3]);
  });
  it("writes the WhatsApp text", () => {
    const names = { jo: "Jo", sam: "Sam", max: "Max" };
    expect(
      settleUpMessage("Tahoe", [{ from: "jo", to: "max", cents: 6420 }, { from: "sam", to: "max", cents: 3000 }], names, "USD"),
    ).toBe("Tahoe settle up: Jo pays Max $64.20, Sam pays Max $30.00.");
    expect(settleUpMessage("Tahoe", [], names, "USD")).toBe("Tahoe settle up: everyone's square.");
  });
});

describe("add expense helpers", () => {
  const trip = { start_date: "2027-01-08", end_date: "2027-01-10" };
  it("defaults the date to today when it is within the trip, otherwise the first day", () => {
    expect(defaultSpentOn(trip, "2027-01-09")).toBe("2027-01-09");
    expect(defaultSpentOn(trip, "2027-01-08")).toBe("2027-01-08");
    expect(defaultSpentOn(trip, "2027-01-10")).toBe("2027-01-10");
    expect(defaultSpentOn(trip, "2026-11-19")).toBe("2027-01-08");
    expect(defaultSpentOn(trip, "2027-02-01")).toBe("2027-01-08");
  });
  it("describes the split live", () => {
    expect(splitSummary(42000, 7, "USD")).toBe("$60.00 each · 7 people");
    expect(splitSummary(42000, 9, "USD")).toBe("$46.66 each · 9 people (a cent more for some)");
    expect(splitSummary(1000, 1, "USD")).toBe("$10.00 · 1 person");
    expect(splitSummary(1000, 0, "USD")).toBe("Pick at least one person");
  });
  it("groups the people: going ones ticked, the rest collapsed, plus anyone already in the expense", () => {
    const members = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    expect(splitGroups(members, new Set(["a", "b"]))).toEqual({ main: [{ id: "a" }, { id: "b" }], others: [{ id: "c" }, { id: "d" }] });
    const g = splitGroups(members, new Set(["a", "b"]), ["d"]);
    expect(g.main.map((m) => m.id)).toEqual(["a", "b", "d"]);
    expect(g.others.map((m) => m.id)).toEqual(["c"]);
  });
});

describe("ledger", () => {
  it("lists expenses and payments newest first, by date and then by when they were added", () => {
    const rows = ledgerRows({
      expenses: [
        exp({ id: "old", spentOn: "2027-01-08", createdAt: "2026-12-01T10:00:00Z" }),
        exp({ id: "new", spentOn: "2027-01-09", createdAt: "2026-12-02T10:00:00Z" }),
        exp({ id: "same-day-later", spentOn: "2027-01-09", createdAt: "2026-12-03T10:00:00Z" }),
      ],
      payments: [pay({ id: "pay", createdAt: "2027-01-12T20:00:00Z" })],
    });
    expect(rows.map((r) => r.id)).toEqual(["pay", "same-day-later", "new", "old"]);
    expect(rows[0].kind).toBe("payment");
  });
  it("is empty with nothing recorded", () => {
    expect(ledgerRows({ expenses: [], payments: [] })).toEqual([]);
  });
});
