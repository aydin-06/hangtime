import { describe, expect, it } from "vitest";
import {
  describeLeg,
  fmtLocal,
  fmtLocalTime,
  groupItinerary,
  hasClockTime,
  tzCaption,
} from "@/lib/trip-format";
import type { TripItem, TripTravel } from "@/lib/types";

const item = (id: string, starts: string | null, over: Partial<TripItem> = {}): TripItem => ({
  id, trip_id: "t", kind: "itinerary", title: id, body: null, location: null, url: null,
  starts_at: starts, ends_at: null, idea_id: null, sort: 0, updated_by: null, updated_at: "2026-11-01T00:00:00Z", ...over,
});
const leg = (over: Partial<TripTravel>): TripTravel => ({
  id: "l", trip_id: "t", user_id: "u", direction: "arriving", mode: "flight", carrier: null, number: null,
  from_place: null, to_place: null, departs_at: null, arrives_at: null, note: null, updated_at: "", ...over,
});

describe("trip times are shown exactly as stored, never converted", () => {
  it("keeps the clock digits whatever the server's zone is", () => {
    expect(fmtLocal("2027-03-21T19:00:00", "EEE MMM d, h:mm a")).toBe("Sun Mar 21, 7:00 PM");
    expect(fmtLocal("2027-01-08T00:30:00", "h:mm a")).toBe("12:30 AM");
    expect(fmtLocal("2027-03-21T19:00:00.000", "h a")).toBe("7 PM");
  });
  it("formats short times and handles empties", () => {
    expect(fmtLocalTime("2027-01-08T19:00:00")).toBe("7 PM");
    expect(fmtLocalTime("2027-01-08T19:30:00")).toBe("7:30 PM");
    expect(fmtLocalTime(null)).toBe("");
    expect(fmtLocal("not a date", "h a")).toBe("");
  });
  it("treats a midnight start as no set time", () => {
    expect(hasClockTime("2027-01-08T00:00:00")).toBe(false);
    expect(hasClockTime("2027-01-08T09:00:00")).toBe(true);
    expect(hasClockTime(null)).toBe(false);
  });
  it("spells out the trip's own zone", () => {
    expect(tzCaption("America/Sao_Paulo", "2027-03-21")).toMatch(/^Times are .*(Brasilia|Brazil)/);
    expect(tzCaption("America/Los_Angeles", "2027-01-08")).toBe("Times are Pacific Standard Time");
    expect(tzCaption("Nowhere/Land", "2027-01-08")).toContain("Nowhere/Land");
  });
});

describe("groupItinerary", () => {
  const days = ["2027-01-08", "2027-01-09", "2027-01-10"];
  it("groups under each day in time order, untimed first, and keeps empty days", () => {
    const out = groupItinerary(
      [item("dinner", "2027-01-08T19:00:00"), item("hike", "2027-01-09T09:00:00"), item("brunch", "2027-01-08T10:30:00"), item("free-day", "2027-01-08T00:00:00")],
      days,
    );
    expect(out.map((d) => d.day)).toEqual(days);
    expect(out[0].items.map((i) => i.id)).toEqual(["free-day", "brunch", "dinner"]);
    expect(out[2].items).toEqual([]);
  });
  it("keeps items outside the trip dates and puts undated items last", () => {
    const out = groupItinerary([item("early", "2027-01-07T08:00:00"), item("whenever", null)], days);
    expect(out.map((d) => d.day)).toEqual(["2027-01-07", ...days, null]);
    expect(out[out.length - 1].items[0].id).toBe("whenever");
  });
});

describe("describeLeg", () => {
  it("shows a flight as carrier and number, with the place and local arrival time", () => {
    const v = describeLeg(leg({ carrier: "United", number: "1234", from_place: "SFO", arrives_at: "2027-01-08T15:40:00" }));
    expect(v).toEqual({ how: "United 1234", place: "from SFO", when: "Fri Jan 8, 3:40 PM", note: null });
  });
  it("shows a car trip as its note", () => {
    expect(describeLeg(leg({ mode: "car", note: "Driving, 3 seats free" })).how).toBe("Driving, 3 seats free");
    expect(describeLeg(leg({ mode: "car" })).how).toBe("Driving");
  });
  it("uses the departure time and destination for leaving", () => {
    const v = describeLeg(leg({ direction: "leaving", carrier: "Delta", number: "88", to_place: "SFO", departs_at: "2027-01-10T18:05:00", arrives_at: "2027-01-10T19:50:00" }));
    expect(v.place).toBe("to SFO");
    expect(v.when).toBe("Sun Jan 10, 6:05 PM");
  });
  it("falls back gracefully when little is entered, and keeps a flight's note separate", () => {
    expect(describeLeg(leg({})).how).toBe("Flight");
    expect(describeLeg(leg({ mode: "other", note: "Train from Oakland" })).how).toBe("Train from Oakland");
    expect(describeLeg(leg({ carrier: "United", note: "window seat" })).note).toBe("window seat");
  });
});
