import { describe, expect, it } from "vitest";
import { estimatedLines, heightRatioFor, layoutCluster, likelyCut, ratioOf, type ClusterInput } from "@/lib/scrapbook/cluster";

const photo = (ratio = 4 / 3) => ({ kind: "image" as const, ratio });
const base: ClusterInput = { id: "5c6e3473-1111-4222-8333-444455556666", index: 0, media: [photo()], descriptionLength: 60, peopleCount: 3, memberCount: 10 };
const mk = (over: Partial<ClusterInput>) => layoutCluster({ ...base, ...over });
const many = (n: number) => Array.from({ length: n }, () => photo());
const ids = Array.from({ length: 200 }, (_, i) => `post-${i}-${(i * 7919).toString(16)}`);

describe("layoutCluster is repeatable", () => {
  it("gives the same output for the same input", () => {
    expect(layoutCluster(base)).toEqual(layoutCluster({ ...base }));
  });
  it("does not depend on anything but the input (a different id looks different)", () => {
    const a = layoutCluster(base);
    const tilts = new Set(ids.map((id) => mk({ id }).leadTilt));
    expect(tilts.size).toBeGreaterThan(20);
    expect(layoutCluster({ ...base, id: "another-post" })).not.toEqual(a);
  });
});

describe("ranges", () => {
  it("keeps every tilt, nudge and ratio in range", () => {
    for (const id of ids) {
      for (const d of [0, 50, 200]) {
        const l = mk({ id, descriptionLength: d });
        expect(l.leadTilt).toBeGreaterThanOrEqual(-4);
        expect(l.leadTilt).toBeLessThanOrEqual(4);
        expect(l.tagTilt).toBeGreaterThanOrEqual(2);
        expect(l.tagTilt).toBeLessThanOrEqual(4);
        expect(Math.abs(l.nudgeX)).toBeLessThanOrEqual(12);
        if (l.story === "card") expect(Math.abs(l.storyTilt)).toBeLessThanOrEqual(1.5);
        if (l.story === "note") {
          expect(l.storyTilt).toBeGreaterThanOrEqual(-2.3);
          expect(l.storyTilt).toBeLessThanOrEqual(-1.7);
        }
        if (l.story === "title") expect(l.storyTilt).toBe(0);
      }
    }
  });
  it("clamps the lead's height between 0.75 and 1.4 times its width", () => {
    expect(heightRatioFor(4 / 3)).toBeCloseTo(0.75); // exactly 3:4 landscape
    expect(heightRatioFor(16 / 9)).toBe(0.75); // wider than that is clamped
    expect(heightRatioFor(1)).toBe(1);
    expect(heightRatioFor(9 / 16)).toBe(1.4); // tall is clamped
    expect(mk({ media: [photo(3)] }).leadHeightRatio).toBe(0.75);
    expect(mk({ media: [photo(0.3)] }).leadHeightRatio).toBe(1.4);
  });
  it("falls back to 4:3 for a missing or bad size", () => {
    expect(ratioOf(null, null)).toBeCloseTo(4 / 3);
    expect(ratioOf(0, 100)).toBeCloseTo(4 / 3);
    expect(ratioOf(800, 400)).toBe(2);
    expect(heightRatioFor(NaN)).toBeCloseTo(0.75);
    expect(heightRatioFor(-1)).toBeCloseTo(0.75);
  });
});

describe("sides", () => {
  it("alternates the lead photo left, right by position", () => {
    expect([0, 1, 2, 3].map((index) => mk({ index }).leadSide)).toEqual(["left", "right", "left", "right"]);
  });
});

describe("story thresholds", () => {
  it("is the title alone with no description", () => expect(mk({ descriptionLength: 0 }).story).toBe("title"));
  it("is a sticky note from 1 to 139 characters", () => {
    expect(mk({ descriptionLength: 1 }).story).toBe("note");
    expect(mk({ descriptionLength: 139 }).story).toBe("note");
  });
  it("is an index card from 140 characters", () => {
    expect(mk({ descriptionLength: 140 }).story).toBe("card");
    expect(mk({ descriptionLength: 2000 }).story).toBe("card");
  });
});

describe("extra media", () => {
  it.each([
    [0, "none", 0, 0],
    [1, "none", 0, 0],
    [2, "overlap", 1, 0],
    [3, "overlap", 1, 1],
    [4, "filmstrip", 3, 0],
    [7, "filmstrip", 3, 3],
  ] as const)("with %i media: %s, %i shown, +%i", (n, extras, extraCount, moreCount) => {
    const l = mk({ media: many(n) });
    expect(l.extras).toBe(extras);
    expect(l.extraCount).toBe(extraCount);
    expect(l.moreCount).toBe(moreCount);
  });
  it("has no lead side for a post with no media", () => {
    const l = mk({ media: [] });
    expect(l.leadSide).toBeNull();
    expect(l.extras).toBe("none");
    expect(l.extraCount).toBe(0);
    expect(l.moreCount).toBe(0);
  });
});

describe("the turnout stamp", () => {
  it("needs 80% of members", () => {
    expect(mk({ peopleCount: 7, memberCount: 10 }).stamp).toBe(false);
    expect(mk({ peopleCount: 8, memberCount: 10 }).stamp).toBe(true);
    expect(mk({ peopleCount: 10, memberCount: 10 }).stamp).toBe(true);
  });
  it("is never shown when there are no members", () => {
    expect(mk({ peopleCount: 0, memberCount: 0 }).stamp).toBe(false);
    expect(mk({ peopleCount: 5, memberCount: 0 }).stamp).toBe(false);
  });
});

describe("a long story's cut", () => {
  it("counts lines by paragraph and length", () => {
    expect(estimatedLines("short")).toBe(1);
    expect(estimatedLines("a\n\nb")).toBe(3);
    expect(estimatedLines("x".repeat(100))).toBe(3);
  });
  it("flags only stories likely to run past 8 lines", () => {
    expect(likelyCut("x".repeat(140))).toBe(false);
    expect(likelyCut("x".repeat(400))).toBe(true);
    expect(likelyCut(Array.from({ length: 9 }, () => "line").join("\n"))).toBe(true);
  });
});
