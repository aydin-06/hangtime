import { describe, expect, it } from "vitest";
import { countdownLabel, dayDiff, tripDays, tripRange, tripStatus, todayIn, tripsForPicker, type TripLike } from "@/lib/trips";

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

import { upcomingTrips } from "@/lib/trips";
import { initialFromParams } from "@/lib/plans";
import { buildPlanMessage } from "@/lib/whatsapp";

describe("upcomingTrips", () => {
  const mk = (slug: string, start: string, end: string, archived = false) => ({
    slug, start_date: start, end_date: end, timezone: "America/Los_Angeles", archived_at: archived ? "2026-11-01T00:00:00Z" : null,
  });
  it("keeps current and future trips, soonest first, and drops past and archived ones", () => {
    const now = new Date("2026-11-15T20:00:00Z");
    const out = upcomingTrips([mk("rio", "2027-03-21", "2027-03-28"), mk("old", "2026-10-01", "2026-10-03"), mk("tahoe", "2027-01-08", "2027-01-10"), mk("gone", "2027-02-01", "2027-02-03", true), mk("now", "2026-11-14", "2026-11-16")], now);
    expect(out.map((t) => t.slug)).toEqual(["now", "tahoe", "rio"]);
  });
});

describe("trip-tagged plans", () => {
  const trips = [{ id: "11111111-1111-4111-8111-111111111111", slug: "tahoe", name: "Tahoe" }];
  it("?trip=<slug> preselects the trip and suggests a title", () => {
    const i = initialFromParams({ trip: "tahoe" }, [], trips);
    expect(i.tripId).toBe(trips[0].id);
    expect(i.title).toBe("Tahoe planning");
  });
  it("keeps a title the person already gave, and ignores unknown trips", () => {
    expect(initialFromParams({ trip: "tahoe", title: "Call" }, [], trips).title).toBe("Call");
    const none = initialFromParams({ trip: "nope" }, [], trips);
    expect(none.tripId).toBeNull();
    expect(none.title).toBe("");
  });
  it("adds 'For: <Trip name>' after the place, only for trip plans", () => {
    const base = { id: "p1", title: "Call", startsAt: new Date("2026-11-18T04:00:00Z"), endsAt: new Date("2026-11-18T05:00:00Z"), where: "Zoom", inCount: 2, minIn: 3, siteUrl: "https://x.app" };
    const withTrip = buildPlanMessage({ ...base, tripName: "Tahoe" }).split("\n");
    expect(withTrip[2]).toBe("📍 Zoom");
    expect(withTrip[3]).toBe("For: Tahoe");
    expect(buildPlanMessage(base)).not.toContain("For:");
  });
});

describe("tripsForPicker", () => {
  const t = (id: string, start: string, end: string, archived: string | null = null) => ({ id, start_date: start, end_date: end, timezone: "America/Los_Angeles", archived_at: archived });
  it("lists past trips first, most recent first, then upcoming trips soonest first", () => {
    const trips = [
      t("rio", "2027-03-21", "2027-03-28"),
      t("yosemite", "2026-05-02", "2026-05-04"),
      t("tahoe", "2027-01-08", "2027-01-10"),
      t("bigsur", "2026-10-09", "2026-10-11"),
    ];
    expect(tripsForPicker(trips, NOV_15).map((x) => x.id)).toEqual(["bigsur", "yosemite", "tahoe", "rio"]);
  });
  it("counts an archived trip as past", () => {
    const trips = [t("tahoe", "2027-01-08", "2027-01-10", "2026-11-01T00:00:00Z"), t("rio", "2027-03-21", "2027-03-28")];
    expect(tripsForPicker(trips, NOV_15).map((x) => x.id)).toEqual(["tahoe", "rio"]);
  });
});
