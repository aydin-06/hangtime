import { describe, expect, it } from "vitest";
import { adventureCount, afterCursorFilter, appendUnique, encodeCursor, entryTag, firstName, groupByMonth, monthHeading, parseCursor } from "@/lib/scrapbook";

const ID = "5c6e3473-d651-4ccd-94c3-69a274a8fa7f";
const STAMP = "2026-11-15T20:00:00.123456+00:00";

describe("cursor", () => {
  it("round-trips", () => {
    const c = { happenedOn: "2026-11-14", createdAt: STAMP, id: ID };
    expect(parseCursor(encodeCursor(c))).toEqual(c);
  });
  it("keeps microseconds exactly, so keyset paging doesn't skip or repeat a post", () => {
    expect(parseCursor(`2026-11-14|${STAMP}|${ID}`)?.createdAt).toBe(STAMP);
  });
  it("rejects anything that isn't exactly a date, a timestamp and a uuid", () => {
    expect(parseCursor(null)).toBeNull();
    expect(parseCursor("")).toBeNull();
    expect(parseCursor("2026-11-14|x|" + ID)).toBeNull();
    expect(parseCursor(`2026-11-14|${STAMP}`)).toBeNull();
    expect(parseCursor(`2026-11-14|${STAMP}|${ID}|extra`)).toBeNull();
    expect(parseCursor(`2026-13-xx|${STAMP}|${ID}`)).toBeNull();
    expect(parseCursor("x".repeat(500))).toBeNull();
  });
  it("cannot smuggle filter syntax into the database query", () => {
    for (const evil of [
      `2026-11-14),id.not.is.null,and(id.eq.1|${STAMP}|${ID}`,
      `2026-11-14|2026-11-15T20:00:00Z"),hidden.eq.true,and(x.eq."|${ID}`,
      `2026-11-14|${STAMP}|${ID}),hidden.eq.true`,
      `2026-11-14|${STAMP}|${ID}"`,
    ]) expect(parseCursor(evil)).toBeNull();
  });
  it("builds the 'after this post' filter with quoted timestamps", () => {
    const f = afterCursorFilter({ happenedOn: "2026-11-14", createdAt: STAMP, id: ID });
    expect(f).toBe(
      `happened_on.lt.2026-11-14,and(happened_on.eq.2026-11-14,created_at.lt."${STAMP}"),and(happened_on.eq.2026-11-14,created_at.eq."${STAMP}",id.lt.${ID})`,
    );
  });
});

describe("month headings", () => {
  const e = (id: string, d: string) => ({ id, happenedOn: d });
  it("groups consecutive posts under 'November 2026' style headings, newest first", () => {
    const g = groupByMonth([e("a", "2026-11-14"), e("b", "2026-11-02"), e("c", "2026-10-30"), e("d", "2026-10-01"), e("f", "2025-12-25")]);
    expect(g.map((x) => x.label)).toEqual(["November 2026", "October 2026", "December 2025"]);
    expect(g.map((x) => x.entries.length)).toEqual([2, 2, 1]);
  });
  it("is empty for no posts", () => expect(groupByMonth([])).toEqual([]));
  it("keeps one heading when a later page continues the same month", () => {
    const first = [e("a", "2026-11-14")];
    const more = [e("b", "2026-11-02"), e("c", "2026-10-30")];
    expect(groupByMonth(appendUnique(first, more)).map((x) => x.label)).toEqual(["November 2026", "October 2026"]);
  });
});

describe("labels", () => {
  it("writes the date and place line in capitals", () => {
    expect(entryTag("2026-11-14", "The Dish")).toBe("NOV 14 · THE DISH");
    expect(entryTag("2026-11-14", null)).toBe("NOV 14");
  });
  it("counts adventures", () => {
    expect(adventureCount(42)).toBe("42 adventures");
    expect(adventureCount(1)).toBe("1 adventure");
    expect(adventureCount(0)).toBe("0 adventures");
  });
  it("never shows a post twice when pages overlap", () => {
    expect(appendUnique([{ id: "a" }, { id: "b" }], [{ id: "b" }, { id: "c" }]).map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
});

describe("month headings", () => {
  const now = new Date("2026-11-17T12:00:00Z");
  it("shows just the month for this year", () => expect(monthHeading("2026-03", now)).toBe("March"));
  it("adds the year for other years", () => {
    expect(monthHeading("2025-10", now)).toBe("October 2025");
    expect(monthHeading("2027-01", now)).toBe("January 2027");
  });
});

describe("firstName", () => {
  it("takes the first word", () => {
    expect(firstName("Jo Rivera")).toBe("Jo");
    expect(firstName("  Always Aroused Aydin ")).toBe("Always");
    expect(firstName("Maya")).toBe("Maya");
  });
});
