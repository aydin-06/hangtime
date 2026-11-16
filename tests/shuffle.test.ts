import { describe, expect, it } from "vitest";
import { rollTilt, shuffleWall, type ShuffleInput } from "@/lib/wall/shuffle";

const p = (id: string, happenedOn: string, kind: ShuffleInput["kind"] = "photo", pinned = false, tilt = 0): ShuffleInput => ({
  id, happenedOn, kind, pinned, tilt,
});
// deterministic rng
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

describe("shuffleWall", () => {
  it("puts the newest post first and keeps a post's pieces together, photos before text", () => {
    const out = shuffleWall(
      [p("old-cap", "2026-09-01", "caption"), p("new-cap", "2026-11-01", "caption"), p("old-photo", "2026-09-01"), p("new-photo", "2026-11-01")],
      seeded(1),
    );
    expect(out.map((o) => o.id)).toEqual(["new-photo", "new-cap", "old-photo", "old-cap"]);
  });

  it("keeps pinned pieces in the positions and tilts they have", () => {
    const list = [p("a", "2026-01-01"), p("pin", "2026-02-01", "photo", true, 4), p("b", "2026-03-01"), p("c", "2026-04-01")];
    const out = shuffleWall(list, seeded(2));
    expect(out[1]).toEqual({ id: "pin", tilt: 4 });
    expect(out.map((o) => o.id)).toEqual(["c", "pin", "b", "a"]);
  });

  it("keeps every piece exactly once", () => {
    const list = Array.from({ length: 25 }, (_, i) => p(`x${i}`, `2026-0${(i % 9) + 1}-10`, i % 4 ? "photo" : "note", i % 7 === 0));
    const out = shuffleWall(list, seeded(3));
    expect(out.map((o) => o.id).sort()).toEqual(list.map((l) => l.id).sort());
  });

  it("re-rolls tilts within -6..6 and neighbours never share one", () => {
    for (let seed = 1; seed < 40; seed++) {
      const list = Array.from({ length: 20 }, (_, i) => p(`x${i}`, "2026-05-05"));
      const out = shuffleWall(list, seeded(seed));
      out.forEach((o, i) => {
        expect(o.tilt).toBeGreaterThanOrEqual(-6);
        expect(o.tilt).toBeLessThanOrEqual(6);
        if (i > 0) expect(o.tilt).not.toBe(out[i - 1].tilt);
      });
    }
  });

  it("handles an empty wall", () => {
    expect(shuffleWall([])).toEqual([]);
  });
});

describe("rollTilt", () => {
  it("avoids the given tilt", () => {
    for (let s = 1; s < 60; s++) expect(rollTilt(seeded(s), [3])).not.toBe(3);
  });
});
