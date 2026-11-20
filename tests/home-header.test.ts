import { describe, expect, it } from "vitest";
import type { AvailabilityData } from "@/lib/availability";
import { datePillText, friendsFreeTonight, greetingFor, greetingName, tonightLine } from "@/lib/home-header";
import { fmtSunset, sunsetOn, sunsetToday } from "@/lib/sun";
import { ptToDate } from "@/lib/time";

// Stanford, the group's map centre.
const LAT = 37.4275;
const LNG = -122.1697;

describe("greetingFor", () => {
  const at = (h: number, m = 0) => ptToDate("2026-11-19", h * 60 + m);
  it("changes with the hour in Pacific time", () => {
    expect(greetingFor(at(4, 59))).toBe("Good evening");
    expect(greetingFor(at(5))).toBe("Good morning");
    expect(greetingFor(at(11, 59))).toBe("Good morning");
    expect(greetingFor(at(12))).toBe("Good afternoon");
    expect(greetingFor(at(16, 59))).toBe("Good afternoon");
    expect(greetingFor(at(17))).toBe("Good evening");
    expect(greetingFor(at(23, 30))).toBe("Good evening");
  });
  it("goes by Pacific time, not the browser's", () => {
    // 2026-11-19 02:00 UTC is 6 PM the evening before in Pacific.
    expect(greetingFor(new Date("2026-11-20T02:00:00Z"))).toBe("Good evening");
    // 2026-11-19 20:00 UTC is noon in Pacific.
    expect(greetingFor(new Date("2026-11-19T20:00:00Z"))).toBe("Good afternoon");
  });
  it("writes the date for the pill", () => {
    expect(datePillText(ptToDate("2026-11-19", 18 * 60))).toBe("Thursday, November 19");
  });
});

describe("sunset", () => {
  it("is about 4:58 PM at Stanford on Nov 19, 2026", () => {
    const t = sunsetOn("2026-11-19", LAT, LNG);
    expect(fmtSunset(t)).toMatch(/^4:(5\d)$/); // 4:50 to 4:59 (weather sites say 4:58 or 4:59)
  });
  it("is about 4:5x PM near the winter solstice and about 8:3x PM near the summer one", () => {
    expect(fmtSunset(sunsetOn("2026-12-21", LAT, LNG))).toMatch(/^4:(4\d|5\d)$/);
    expect(fmtSunset(sunsetOn("2026-06-21", LAT, LNG))).toMatch(/^8:(2\d|3\d)$/);
  });
  it("uses the Pacific day even when the moment is in the next UTC day", () => {
    const now = new Date("2026-11-20T02:00:00Z"); // evening of Nov 19 in Pacific
    expect(fmtSunset(sunsetToday(now, LAT, LNG)!)).toBe(fmtSunset(sunsetOn("2026-11-19", LAT, LNG)));
  });
});

describe("tonightLine", () => {
  const sunset = sunsetOn("2026-11-19", LAT, LNG);
  const before = ptToDate("2026-11-19", 14 * 60);
  const after = ptToDate("2026-11-19", 19 * 60);
  it("counts friends, with the sunset before it happens", () => {
    expect(tonightLine(6, sunset, before)).toBe(`6 friends are free tonight, and the sun sets at ${fmtSunset(sunset)}.`);
    expect(tonightLine(1, sunset, before)).toBe(`1 friend is free tonight, and the sun sets at ${fmtSunset(sunset)}.`);
    expect(tonightLine(0, sunset, before)).toBe(`Nobody's free tonight yet, and the sun sets at ${fmtSunset(sunset)}.`);
  });
  it("drops the sunset part once the sun has set", () => {
    expect(tonightLine(6, sunset, after)).toBe("6 friends are free tonight.");
    expect(tonightLine(0, sunset, after)).toBe("Nobody's free tonight yet.");
  });
  it("copes with a place where the sun does not set", () => {
    expect(tonightLine(2, null, before)).toBe("2 friends are free tonight.");
  });
});

describe("friendsFreeTonight", () => {
  const members = [
    { id: "me", name: "Me" },
    { id: "a", name: "A" },
    { id: "b", name: "B" },
    { id: "c", name: "C" },
  ];
  const data = (over: Partial<AvailabilityData> = {}): AvailabilityData => ({ members, busyBlocks: [], skips: [], conflicts: [], confirmedPlans: [], ...over });
  // Thursday Nov 19, 2026: Monday-based day of week 3.
  const NOW = ptToDate("2026-11-19", 15 * 60);
  const busy = (userId: string, startMin: number, endMin: number) => ({ userId, dayOfWeek: 3, startMin, endMin, label: null });

  it("counts the other members who are free, never the viewer", () => {
    expect(friendsFreeTonight(data(), "me", NOW)).toBe(3);
  });
  it("needs two hours in a row between 5 PM and midnight", () => {
    // A is busy 5 to 10 PM: only 10 PM to midnight is left, exactly two hours, so A still counts.
    // B is busy 5 to 10:30 PM: 90 minutes left, so B does not.
    const d = data({ busyBlocks: [busy("a", 17 * 60, 22 * 60), busy("b", 17 * 60, 22 * 60 + 30)] });
    expect(friendsFreeTonight(d, "me", NOW)).toBe(2); // a and c
  });
  it("counts someone with only short gaps as busy", () => {
    const d = data({ busyBlocks: [busy("a", 17 * 60, 18 * 60 + 30), busy("a", 19 * 60 + 30, 20 * 60 + 30), busy("a", 21 * 60 + 30, 24 * 60)] });
    expect(friendsFreeTonight(d, "me", NOW)).toBe(2); // gaps of 60 minutes only
  });
  it("only counts what is left of tonight", () => {
    const late = ptToDate("2026-11-19", 22 * 60 + 30); // 90 minutes left
    expect(friendsFreeTonight(data(), "me", late)).toBe(0);
  });
  it("treats a confirmed plan someone is in as busy", () => {
    const plan = { id: "p", title: "Dinner", startsAt: ptToDate("2026-11-19", 18 * 60), endsAt: ptToDate("2026-11-19", 23 * 60 + 30), inUserIds: ["a", "b", "c"] };
    // 11:30 PM to midnight is only 30 minutes.
    expect(friendsFreeTonight(data({ confirmedPlans: [plan] }), "me", NOW)).toBe(0);
  });
});

describe("greetingName", () => {
  it("is the last word of the display name", () => {
    expect(greetingName("Always Aroused Aydin")).toBe("Aydin");
    expect(greetingName("Almost A*** Azeem")).toBe("Azeem");
    expect(greetingName("Kripplingly Kinky Kalen")).toBe("Kalen");
  });
  it("is the whole name when it is one word, and ignores extra spaces", () => {
    expect(greetingName("RDB")).toBe("RDB");
    expect(greetingName("  Jo   Max  ")).toBe("Max");
  });
  it("is empty for an empty name", () => {
    expect(greetingName("")).toBe("");
    expect(greetingName("   ")).toBe("");
  });
});
