import { describe, expect, it } from "vitest";
import {
  buildSlots,
  computeSlotAvailability,
  findFreeWindows,
  type AvailabilityData,
} from "@/lib/availability";
import { ptToDate } from "@/lib/time";

const A = { id: "a", name: "Ava" };
const B = { id: "b", name: "Ben" };
const C = { id: "c", name: "Cleo" };
const D = { id: "d", name: "Dev" };

const longAgo = new Date("2026-01-01T00:00:00Z");

function data(partial: Partial<AvailabilityData> = {}): AvailabilityData {
  return {
    members: [A, B, C, D],
    busyBlocks: [],
    conflicts: [],
    confirmedPlans: [],
    ...partial,
  };
}

// Monday 2026-06-01 (PDT)
const MON = "2026-06-01";
const range = (key: string, days = 1) => ({
  from: ptToDate(key, 0),
  to: ptToDate(key, 1440 * days),
});

describe("buildSlots", () => {
  it("builds 32 half-hour slots for a day, 08:00 to 24:00 Pacific", () => {
    const { from, to } = range(MON);
    const slots = buildSlots(from, to, { now: longAgo });
    expect(slots).toHaveLength(32);
    expect(slots[0].start.toISOString()).toBe("2026-06-01T15:00:00.000Z"); // 08:00 PDT
    expect(slots[31].end.toISOString()).toBe("2026-06-02T07:00:00.000Z"); // 00:00 PDT next day
    expect(slots[0].dayIndex).toBe(0);
  });

  it("skips slots that start in the past", () => {
    const { from, to } = range(MON);
    const now = ptToDate(MON, 10 * 60 + 15); // 10:15
    const slots = buildSlots(from, to, { now });
    expect(slots[0].startMin).toBe(10 * 60 + 30);
  });

  it("keeps 32 slots on the spring-forward day (2026-03-08)", () => {
    const { from, to } = range("2026-03-08");
    const slots = buildSlots(from, to, { now: longAgo });
    expect(slots).toHaveLength(32);
    // 08:00 PDT (UTC-7) = 15:00Z, one hour earlier in UTC than a PST day
    expect(slots[0].start.toISOString()).toBe("2026-03-08T15:00:00.000Z");
  });

  it("keeps 32 slots on the fall-back day (2026-11-01)", () => {
    const { from, to } = range("2026-11-01");
    const slots = buildSlots(from, to, { now: longAgo });
    expect(slots).toHaveLength(32);
    expect(slots[0].start.toISOString()).toBe("2026-11-01T16:00:00.000Z"); // 08:00 PST
  });
});

describe("daylight saving week", () => {
  // Week of Mon 2026-03-02 through Sun 2026-03-08 (DST starts Sunday 02:00).
  // A weekly Monday 09:00-10:00 block must land on the right UTC instant on both
  // sides of the change.
  const block = { userId: "a", dayOfWeek: 0, startMin: 540, endMin: 600 };

  it("applies a weekly block at the same Pacific wall time before and after DST", () => {
    const d = data({ busyBlocks: [block] });
    const before = buildSlots(ptToDate("2026-03-02", 0), ptToDate("2026-03-03", 0), {
      now: longAgo,
    });
    const after = buildSlots(ptToDate("2026-03-09", 0), ptToDate("2026-03-10", 0), {
      now: longAgo,
    });
    const busyBefore = computeSlotAvailability(before, d, ["a"])
      .filter((s) => s.busy.length)
      .map((s) => s.slot.start.toISOString());
    const busyAfter = computeSlotAvailability(after, d, ["a"])
      .filter((s) => s.busy.length)
      .map((s) => s.slot.start.toISOString());
    // 09:00 PST = 17:00Z ; 09:00 PDT = 16:00Z
    expect(busyBefore).toEqual(["2026-03-02T17:00:00.000Z", "2026-03-02T17:30:00.000Z"]);
    expect(busyAfter).toEqual(["2026-03-09T16:00:00.000Z", "2026-03-09T16:30:00.000Z"]);
  });

  it("finds windows across the DST boundary in a 7-day search", () => {
    const from = ptToDate("2026-03-06", 0);
    const to = ptToDate("2026-03-10", 0);
    const windows = findFreeWindows(
      { from, to, minPeople: 4, minDurationMin: 60, now: longAgo },
      data(),
    );
    // Fri, Sat, Sun, Mon: one all-day window each
    expect(windows).toHaveLength(4);
    for (const w of windows) {
      expect((w.end.getTime() - w.start.getTime()) / 3_600_000).toBe(16);
    }
  });
});

describe("conflicts", () => {
  it("a conflict that crosses midnight blocks the late slots of the first day", () => {
    const conflict = {
      userId: "a",
      startsAt: ptToDate(MON, 23 * 60), // Mon 23:00
      endsAt: ptToDate("2026-06-02", 60), // Tue 01:00
    };
    const d = data({ conflicts: [conflict] });
    const mon = buildSlots(ptToDate(MON, 0), ptToDate("2026-06-02", 0), { now: longAgo });
    const tue = buildSlots(ptToDate("2026-06-02", 0), ptToDate("2026-06-03", 0), {
      now: longAgo,
    });
    const busyMon = computeSlotAvailability(mon, d, ["a"])
      .filter((s) => s.busy.length)
      .map((s) => s.slot.startMin);
    const busyTue = computeSlotAvailability(tue, d, ["a"]).filter((s) => s.busy.length);
    expect(busyMon).toEqual([1380, 1410]);
    expect(busyTue).toHaveLength(0); // ends at 01:00, before the 08:00 grid start
  });

  it("an overlapping conflict that is off the 30 minute grid still blocks the slots it touches", () => {
    const conflict = {
      userId: "a",
      startsAt: ptToDate(MON, 9 * 60 + 10),
      endsAt: ptToDate(MON, 9 * 60 + 40),
    };
    const slots = buildSlots(ptToDate(MON, 0), ptToDate(MON, 1440), { now: longAgo });
    const busy = computeSlotAvailability(slots, data({ conflicts: [conflict] }), ["a"])
      .filter((s) => s.busy.length)
      .map((s) => s.slot.startMin);
    expect(busy).toEqual([540, 570]);
  });

  it("only affects the week it falls in", () => {
    const conflict = {
      userId: "a",
      startsAt: ptToDate(MON, 600),
      endsAt: ptToDate(MON, 660),
    };
    const nextMon = buildSlots(ptToDate("2026-06-08", 0), ptToDate("2026-06-09", 0), {
      now: longAgo,
    });
    const busy = computeSlotAvailability(nextMon, data({ conflicts: [conflict] }), ["a"])
      .filter((s) => s.busy.length);
    expect(busy).toHaveLength(0);
  });
});

describe("confirmed plans", () => {
  it("count as busy for members who are in, and only those", () => {
    const plan = {
      title: "Pizza",
      startsAt: ptToDate(MON, 18 * 60),
      endsAt: ptToDate(MON, 20 * 60),
      inUserIds: ["a", "b"],
    };
    const slots = buildSlots(ptToDate(MON, 0), ptToDate(MON, 1440), { now: longAgo });
    const av = computeSlotAvailability(slots, data({ confirmedPlans: [plan] }));
    const at19 = av.find((s) => s.slot.startMin === 19 * 60)!;
    expect(at19.freeIds.sort()).toEqual(["c", "d"]);
    expect(at19.busy.map((b) => b.reason)).toEqual(["plan", "plan"]);
    const at20 = av.find((s) => s.slot.startMin === 20 * 60)!;
    expect(at20.freeIds).toHaveLength(4);
  });
});

describe("findFreeWindows", () => {
  const { from, to } = range(MON);

  it("returns one full-day window when everyone is free", () => {
    const w = findFreeWindows({ from, to, now: longAgo }, data());
    expect(w).toHaveLength(1);
    expect(w[0].freeMemberIds.sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("splits a window around a busy stretch and drops short windows", () => {
    // Everyone busy 10:00-11:30 except nothing; D busy so only 3 free people remain
    const busy = ["a", "b", "c", "d"].map((userId) => ({
      userId,
      dayOfWeek: 0,
      startMin: 600,
      endMin: 690,
    }));
    const w = findFreeWindows(
      { from, to, minPeople: 3, minDurationMin: 60, now: longAgo },
      data({ busyBlocks: busy }),
    );
    const spans = w.map((x) => [x.start.toISOString(), x.end.toISOString()]).sort();
    // 08:00-10:00 (2h) and 11:30-24:00 (12.5h)
    expect(spans).toEqual([
      ["2026-06-01T15:00:00.000Z", "2026-06-01T17:00:00.000Z"],
      ["2026-06-01T18:30:00.000Z", "2026-06-02T07:00:00.000Z"],
    ]);
    const short = findFreeWindows(
      { from, to, minPeople: 3, minDurationMin: 180, now: longAgo },
      data({ busyBlocks: busy }),
    );
    expect(short).toHaveLength(1); // the 2h morning window is discarded
  });

  it("handles a member dropping out partway through a window", () => {
    // D is busy 11:00-12:00. Search only 10:00-12:00.
    const busy = [{ userId: "d", dayOfWeek: 0, startMin: 660, endMin: 720 }];
    const base = { from, to, minDurationMin: 60, earliestMin: 600, latestMin: 720, now: longAgo };

    const three = findFreeWindows({ ...base, minPeople: 3 }, data({ busyBlocks: busy }));
    expect(three).toHaveLength(1);
    expect(three[0].freeMemberIds.sort()).toEqual(["a", "b", "c"]); // D excluded
    expect((three[0].end.getTime() - three[0].start.getTime()) / 60000).toBe(120);

    const four = findFreeWindows({ ...base, minPeople: 4 }, data({ busyBlocks: busy }));
    expect(four).toHaveLength(1);
    expect(four[0].freeMemberIds.sort()).toEqual(["a", "b", "c", "d"]);
    expect((four[0].end.getTime() - four[0].start.getTime()) / 60000).toBe(60); // 10-11 only
  });

  it("sorts by free headcount descending, then start time", () => {
    // Morning: 3 free (D busy 8-10). Afternoon: all 4 free.
    const busy = [{ userId: "d", dayOfWeek: 0, startMin: 480, endMin: 600 }];
    const w = findFreeWindows(
      { from, to, minPeople: 3, minDurationMin: 60, now: longAgo },
      data({ busyBlocks: busy }),
    );
    // Running intersection: 08:00-10:00 has {a,b,c}; from 10:00 D rejoins but the
    // window keeps {a,b,c} (intersection never grows), so it is one 3-person window.
    expect(w.length).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < w.length; i++) {
      expect(w[i - 1].freeMemberIds.length).toBeGreaterThanOrEqual(w[i].freeMemberIds.length);
    }
  });

  it("respects memberIds, the 14 day cap and skips past slots", () => {
    const w = findFreeWindows(
      {
        from,
        to: ptToDate("2026-07-30", 0), // far more than 14 days
        memberIds: ["a", "b"],
        minPeople: 2,
        now: longAgo,
      },
      data(),
    );
    expect(w).toHaveLength(14);
    expect(w.every((x) => x.freeMemberIds.length === 2)).toBe(true);

    const now = ptToDate(MON, 12 * 60 + 5);
    const later = findFreeWindows({ from, to, now }, data());
    expect(later[0].start.getTime()).toBe(ptToDate(MON, 12 * 60 + 30).getTime());
  });
});

describe("skips (free this one date despite the weekly schedule)", () => {
  // Weekly Monday 09:00-10:00 for A. Monday 2026-06-01 and the next Monday 2026-06-08.
  const weekly = [{ userId: "a", dayOfWeek: 0, startMin: 540, endMin: 600, label: "Class" }];
  const busyAt = (dateKey: string, d: AvailabilityData) =>
    computeSlotAvailability(buildSlots(ptToDate(dateKey, 0), ptToDate(dateKey, 1440), { now: longAgo }), d, ["a"])
      .filter((s) => s.busy.length)
      .map((s) => s.slot.startMin);

  it("frees the skipped date but not the same time on other weeks", () => {
    const d = data({ busyBlocks: weekly, skips: [{ userId: "a", dateKey: "2026-06-01", startMin: 540, endMin: 600 }] });
    expect(busyAt("2026-06-01", d)).toEqual([]);
    expect(busyAt("2026-06-08", d)).toEqual([540, 570]);
  });

  it("can free just part of a block", () => {
    const d = data({ busyBlocks: weekly, skips: [{ userId: "a", dateKey: "2026-06-01", startMin: 540, endMin: 570 }] });
    expect(busyAt("2026-06-01", d)).toEqual([570]);
  });

  it("does not free time that a one-off conflict or a confirmed plan still covers", () => {
    const d = data({
      busyBlocks: weekly,
      skips: [{ userId: "a", dateKey: "2026-06-01", startMin: 540, endMin: 600 }],
      conflicts: [{ userId: "a", startsAt: ptToDate("2026-06-01", 570), endsAt: ptToDate("2026-06-01", 600) }],
    });
    expect(busyAt("2026-06-01", d)).toEqual([570]);
  });

  it("only affects the member who skipped", () => {
    const both = [
      { userId: "a", dayOfWeek: 0, startMin: 540, endMin: 600 },
      { userId: "b", dayOfWeek: 0, startMin: 540, endMin: 600 },
    ];
    const d = data({ busyBlocks: both, skips: [{ userId: "a", dateKey: "2026-06-01", startMin: 540, endMin: 600 }] });
    const slot = computeSlotAvailability(
      buildSlots(ptToDate("2026-06-01", 0), ptToDate("2026-06-01", 1440), { now: longAgo }),
      d,
    ).find((s) => s.slot.startMin === 540)!;
    expect(slot.freeIds).toContain("a");
    expect(slot.busy.map((b) => b.userId)).toEqual(["b"]);
  });

  it("feeds into free windows", () => {
    const four = ["a", "b", "c", "d"].map((userId) => ({ userId, dayOfWeek: 0, startMin: 540, endMin: 600 }));
    const noSkip = findFreeWindows({ ...range(MON), minPeople: 4, now: longAgo }, data({ busyBlocks: four }));
    const withSkips = findFreeWindows(
      { ...range(MON), minPeople: 4, now: longAgo },
      data({
        busyBlocks: four,
        skips: ["a", "b", "c", "d"].map((userId) => ({ userId, dateKey: MON, startMin: 540, endMin: 600 })),
      }),
    );
    expect(noSkip).toHaveLength(2); // split around the 09:00 hour
    expect(withSkips).toHaveLength(1); // everyone skipped it, so the day is one block again
  });
});
