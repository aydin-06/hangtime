import { describe, expect, it } from "vitest";
import { hangLine, medalChipText, medalForRank, medalName, rankPlaces } from "@/lib/places-rank";

const NOW = new Date("2026-11-18T20:00:00Z");
const day = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
const hangs = (id: string, ...daysAgo: number[]) => daysAgo.map((n) => ({ placeId: id, at: day(n) }));
const names = (ids: string[]) => Object.fromEntries(ids.map((i) => [i, i.toUpperCase()]));

describe("rankPlaces", () => {
  it("ranks nothing when there are no hangs", () => {
    expect(rankPlaces([], {}, NOW).size).toBe(0);
  });

  it("ranks fewer than nine places, all with a medal by their position", () => {
    const r = rankPlaces([...hangs("a", 1, 2, 3), ...hangs("b", 1, 2), ...hangs("c", 1), ...hangs("d", 5), ...hangs("e", 6)], names(["a", "b", "c", "d", "e"]), NOW);
    expect([...r.keys()]).toEqual(["a", "b", "c", "d", "e"]);
    expect(r.get("a")).toMatchObject({ count: 3, rank: 1, medal: "gold" });
    expect(r.get("c")?.medal).toBe("gold");
    expect(r.get("d")).toMatchObject({ rank: 4, medal: "silver" });
    expect(r.get("e")).toMatchObject({ rank: 5, medal: "silver" });
  });

  it("breaks a tie by the most recent hang", () => {
    const r = rankPlaces([...hangs("old", 30, 40), ...hangs("new", 2, 50)], names(["old", "new"]), NOW);
    expect(r.get("new")?.rank).toBe(1);
    expect(r.get("old")?.rank).toBe(2);
    expect(r.get("new")?.lastAt).toBe(day(2));
  });

  it("breaks a tie on count and recency by name", () => {
    const r = rankPlaces([...hangs("z", 3), ...hangs("m", 3)], { z: "Zebra Cafe", m: "Mango Hut" }, NOW);
    expect(r.get("m")?.rank).toBe(1);
    expect(r.get("z")?.rank).toBe(2);
  });

  it("gives exactly nine places a medal each: three gold, three silver, three bronze", () => {
    const ids = Array.from({ length: 9 }, (_, i) => `p${i + 1}`);
    const all = ids.flatMap((id, i) => hangs(id, ...Array.from({ length: 10 - i }, (_, k) => k + 1)));
    const r = rankPlaces(all, names(ids), NOW);
    expect(ids.map((id) => r.get(id)?.medal)).toEqual(["gold", "gold", "gold", "silver", "silver", "silver", "bronze", "bronze", "bronze"]);
  });

  it("leaves places after the ninth without a medal, but still ranked", () => {
    const ids = Array.from({ length: 12 }, (_, i) => `p${String(i + 1).padStart(2, "0")}`);
    const all = ids.flatMap((id, i) => hangs(id, ...Array.from({ length: 13 - i }, (_, k) => k + 1)));
    const r = rankPlaces(all, names(ids), NOW);
    expect(r.get("p09")?.medal).toBe("bronze");
    expect(r.get("p10")).toMatchObject({ rank: 10, medal: null });
    expect(r.get("p12")).toMatchObject({ rank: 12, medal: null });
    expect([...r.values()].filter((x) => x.medal).length).toBe(9);
  });

  it("ignores a hang 91 days ago but counts one 89 days ago", () => {
    const r = rankPlaces([...hangs("a", 91, 120), ...hangs("b", 89)], names(["a", "b"]), NOW);
    expect(r.has("a")).toBe(false);
    expect(r.get("b")?.count).toBe(1);
  });

  it("ignores hangs that are still in the future", () => {
    expect(rankPlaces([{ placeId: "a", at: new Date(NOW.getTime() + 3_600_000).toISOString() }], {}, NOW).size).toBe(0);
  });

  it("counts a post's bare date as that day", () => {
    const r = rankPlaces([{ placeId: "a", at: "2026-11-14" }, { placeId: "a", at: "2026-08-01" }], { a: "A" }, NOW);
    expect(r.get("a")).toMatchObject({ count: 1, lastAt: "2026-11-14" }); // Aug 1 is more than 90 days back
  });
});

describe("medals", () => {
  it("maps ranks to medals", () => {
    expect([1, 3, 4, 6, 7, 9, 10].map(medalForRank)).toEqual(["gold", "gold", "silver", "silver", "bronze", "bronze", null]);
  });
  it("names a medalled marker for screen readers", () => {
    expect(medalName("Coho", { count: 5, lastAt: "", rank: 1, medal: "gold" })).toBe("Coho, gold, number 1 spot");
    expect(medalName("Coho", { count: 1, lastAt: "", rank: 11, medal: null })).toBe("Coho");
    expect(medalName("Coho", undefined)).toBe("Coho");
  });
});

describe("place card lines", () => {
  it("says how many hangs and when the last one was", () => {
    expect(hangLine({ count: 6, lastAt: "2026-11-09", rank: 4, medal: "silver" })).toBe("6 hangs · last one Nov 9");
    expect(hangLine({ count: 1, lastAt: "2026-11-14T03:00:00Z", rank: 12, medal: null })).toBe("1 hang · last one Nov 13"); // Pacific evening
    expect(hangLine(undefined)).toBe("No hangs in the last 3 months");
  });
  it("labels the medal chip", () => {
    expect(medalChipText({ count: 6, lastAt: "", rank: 4, medal: "silver" })).toBe("Silver · #4 spot");
    expect(medalChipText({ count: 9, lastAt: "", rank: 1, medal: "gold" })).toBe("Gold · #1 spot");
    expect(medalChipText({ count: 1, lastAt: "", rank: 10, medal: null })).toBeNull();
  });
});
