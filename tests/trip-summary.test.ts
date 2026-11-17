import { describe, expect, it } from "vitest";
import {
  archivedMeta, countdownPill, coverPath, coverPlaceholder, coverThumbPath, goingText, isCoverPathOf, notGoingText, rangeWithYear, scaledHeight,
  scrapbookLink, statusChips, travelText,
} from "@/lib/trip-summary";
import type { TripLike } from "@/lib/trips";

const trip = (start: string, end: string, archived: string | null = null): TripLike => ({ start_date: start, end_date: end, timezone: "America/Los_Angeles", archived_at: archived });
const NOON = (d: string) => new Date(`${d}T20:00:00Z`); // noon Pacific
const TRIP = "d61586d6-e9f8-41ea-9797-570c4132ad92";

describe("countdown pill", () => {
  const tahoe = trip("2027-01-08", "2027-01-10");
  it("counts days, reads tomorrow and now", () => {
    expect(countdownPill(tahoe, NOON("2026-11-17"))).toBe("In 52 days");
    expect(countdownPill(tahoe, NOON("2027-01-06"))).toBe("In 2 days");
    expect(countdownPill(tahoe, NOON("2027-01-07"))).toBe("Starts tomorrow");
    expect(countdownPill(tahoe, NOON("2027-01-08"))).toBe("Happening now");
    expect(countdownPill(tahoe, NOON("2027-01-10"))).toBe("Happening now");
  });
  it("calls an ended or archived trip past", () => {
    expect(countdownPill(tahoe, NOON("2027-01-11"))).toBe("Past");
    expect(countdownPill(trip("2027-03-01", "2027-03-05", "2027-01-01T00:00:00Z"), NOON("2026-11-17"))).toBe("Past");
  });
});

describe("going and chips", () => {
  it("writes the going line, with the opt-out part only when someone opted out", () => {
    expect(goingText(8)).toBe("8 going");
    expect(notGoingText(2)).toBe("· 2 can’t make it");
    expect(notGoingText(0)).toBe("");
  });
  it("builds the three chips with the right numbers and tones", () => {
    expect(statusChips({ hasLodging: true, travelIn: 5, going: 8, ideas: 6 })).toEqual([
      { text: "Lodging set", tone: "good" },
      { text: "5 of 8 travel in", tone: "plain" },
      { text: "6 ideas", tone: "plain" },
    ]);
    expect(statusChips({ hasLodging: false, travelIn: 0, going: 10, ideas: 1 })).toEqual([
      { text: "No lodging yet", tone: "bad" },
      { text: "0 of 10 travel in", tone: "plain" },
      { text: "1 idea", tone: "plain" },
    ]);
    expect(travelText(3, 3)).toBe("3 of 3 travel in");
  });
});

describe("archive", () => {
  it("writes the range with a year and the number who went", () => {
    expect(rangeWithYear(trip("2026-10-09", "2026-10-11"))).toBe("Oct 9 to 11, 2026");
    expect(rangeWithYear(trip("2026-10-30", "2026-11-02"))).toBe("Oct 30 to Nov 2, 2026");
    expect(rangeWithYear(trip("2026-12-28", "2027-01-02"))).toBe("Dec 28, 2026 to Jan 2, 2027");
    expect(archivedMeta(trip("2026-10-09", "2026-10-11"), 7)).toBe("Oct 9 to 11, 2026 · 7 went");
  });
  it("links to the trip's scrapbook posts, or to adding one", () => {
    expect(scrapbookLink("big-sur", 3)).toEqual({ href: "/scrapbook?trip=big-sur", label: "In scrapbook" });
    expect(scrapbookLink("big-sur", 0)).toEqual({ href: "/posts/new?trip=big-sur", label: "Add to scrapbook" });
  });
});

describe("placeholder cover", () => {
  it("is the same every time for a trip and uses palette values", () => {
    expect(coverPlaceholder(TRIP)).toEqual(coverPlaceholder(TRIP));
    const c = coverPlaceholder(TRIP);
    expect(c.tone).toMatch(/^#[0-9A-F]{6}$/);
    expect(c.shape).toMatch(/^polygon\(/);
  });
  it("gives different trips a spread of looks", () => {
    const looks = new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(coverPlaceholder(`trip-${i}`))));
    expect(looks.size).toBeGreaterThan(4);
  });
});

describe("cover files", () => {
  it("keeps covers and thumbnails inside the trip's own folder", () => {
    const p = coverPath(TRIP, "abc-123");
    expect(p).toBe(`trips/${TRIP}/abc-123.jpg`);
    expect(coverThumbPath(p)).toBe(`trips/${TRIP}/abc-123_thumb.jpg`);
    expect(isCoverPathOf(p, TRIP)).toBe(true);
  });
  it("refuses another trip's folder, nested paths, a thumbnail as the cover, and other types", () => {
    expect(isCoverPathOf(`trips/other/abc.jpg`, TRIP)).toBe(false);
    expect(isCoverPathOf(`trips/${TRIP}/a/b.jpg`, TRIP)).toBe(false);
    expect(isCoverPathOf(`trips/${TRIP}/abc_thumb.jpg`, TRIP)).toBe(false);
    expect(isCoverPathOf(`trips/${TRIP}/abc.png`, TRIP)).toBe(false);
    expect(isCoverPathOf(`posts/${TRIP}/abc.jpg`, TRIP)).toBe(false);
  });
  it("scales the height to keep the photo's shape", () => {
    expect(scaledHeight(4000, 3000, 1200)).toBe(900);
    expect(scaledHeight(3000, 4000, 1200)).toBe(1600);
  });
});
