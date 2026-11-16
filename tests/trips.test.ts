import { describe, expect, it } from "vitest";
import { countdownLabel, dayDiff, tripDays, tripRange, tripStatus, todayIn, type TripLike } from "@/lib/trips";

const tahoe: TripLike = { start_date: "2027-01-08", end_date: "2027-01-10", timezone: "America/Los_Angeles", archived_at: null };
const rio: TripLike = { start_date: "2027-03-21", end_date: "2027-03-28", timezone: "America/Sao_Paulo", archived_at: null };
const NOV_15 = new Date("2026-11-15T20:00:00Z"); // noon Pacific

describe("countdown", () => {
  it("counts days to Tahoe and Rio from Nov 15 2026", () => {
    expect(countdownLabel(tahoe, NOV_15)).toBe("54 days");
    expect(countdownLabel(rio, NOV_15)).toBe("126 days");
  });

  it("says 1 day, Today, Now and Past at the right moments", () => {
    expect(countdownLabel(tahoe, new Date("2027-01-07T20:00:00Z"))).toBe("1 day");
    expect(countdownLabel(tahoe, new Date("2027-01-08T20:00:00Z"))).toBe("Now");
    expect(countdownLabel(tahoe, new Date("2027-01-10T20:00:00Z"))).toBe("Now");
    expect(countdownLabel(tahoe, new Date("2027-01-11T20:00:00Z"))).toBe("Past");
  });

  it("uses the trip's own time zone for 'today'", () => {
    // 02:00 UTC on Mar 22 is 23:00 on Mar 21 in Sao Paulo (UTC-3), so the trip is still on.
    const t = new Date("2027-03-22T02:00:00Z");
    expect(todayIn("America/Sao_Paulo", t)).toBe("2027-03-21");
    expect(tripStatus(rio, t)).toBe("ongoing");
    expect(tripStatus(rio, new Date("2027-03-29T01:30:00Z"))).toBe("ongoing"); // 22:30 Mar 28 in Sao Paulo
    expect(tripStatus(rio, new Date("2027-03-29T03:30:00Z"))).toBe("past"); // 00:30 Mar 29 in Sao Paulo
  });

  it("an archived trip is past even before it starts", () => {
    expect(tripStatus({ ...tahoe, archived_at: "2026-11-01T00:00:00Z" }, NOV_15)).toBe("past");
  });
});

describe("tripRange and tripDays", () => {
  it("formats ranges", () => {
    expect(tripRange(tahoe)).toBe("Jan 8 to 10");
    expect(tripRange(rio)).toBe("Mar 21 to 28");
    expect(tripRange({ start_date: "2027-01-30", end_date: "2027-02-02" })).toBe("Jan 30 to Feb 2");
    expect(tripRange({ start_date: "2027-01-08", end_date: "2027-01-08" })).toBe("Jan 8");
  });

  it("lists every day of a trip, across a month boundary", () => {
    expect(tripDays(tahoe)).toEqual(["2027-01-08", "2027-01-09", "2027-01-10"]);
    expect(tripDays({ start_date: "2027-01-30", end_date: "2027-02-02" })).toEqual(["2027-01-30", "2027-01-31", "2027-02-01", "2027-02-02"]);
  });

  it("dayDiff is signed", () => {
    expect(dayDiff("2027-01-08", "2027-01-10")).toBe(2);
    expect(dayDiff("2027-01-10", "2027-01-08")).toBe(-2);
  });
});
