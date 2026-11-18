import { describe, expect, it } from "vitest";
import { bestTimeCards, suggestSlot } from "@/lib/best-times";
import { ptToDate } from "@/lib/time";

const at = (date: string, h: number, m = 0) => ptToDate(date, h * 60 + m);
const MEMBERS = [
  { id: "a", name: "Aydin" },
  { id: "b", name: "Jo" },
  { id: "c", name: "Maya" },
  { id: "d", name: "Sam" },
];
const NOW = at("2026-11-17", 12);

describe("suggestSlot", () => {
  it("prefers 7 to 9 PM when the window allows it", () => {
    expect(suggestSlot({ start: at("2026-11-18", 17), end: at("2026-11-18", 22), freeMemberIds: [] })).toEqual({ date: "2026-11-18", start: "19:00", end: "21:00" });
  });
  it("starts at the window start when 7 PM does not fit", () => {
    expect(suggestSlot({ start: at("2026-11-18", 10), end: at("2026-11-18", 13), freeMemberIds: [] })).toEqual({ date: "2026-11-18", start: "10:00", end: "12:00" });
    expect(suggestSlot({ start: at("2026-11-18", 18), end: at("2026-11-18", 20, 30), freeMemberIds: [] })).toEqual({ date: "2026-11-18", start: "18:00", end: "20:00" });
  });
  it("never runs past the end of a short window", () => {
    expect(suggestSlot({ start: at("2026-11-18", 14), end: at("2026-11-18", 15), freeMemberIds: [] })).toEqual({ date: "2026-11-18", start: "14:00", end: "15:00" });
  });
});

describe("bestTimeCards", () => {
  const window = (freeIds: string[], day = "2026-11-18") => ({ start: at(day, 19), end: at(day, 21), freeMemberIds: freeIds });
  it("says everyone is free", () => {
    const [c] = bestTimeCards([window(["a", "b", "c", "d"])], MEMBERS, NOW);
    expect(c.who).toBe("Everyone is free");
    expect(c.step).toBe(4);
    expect(c.free).toBe(4);
    expect(c.total).toBe(4);
  });
  it("names up to two people who are busy, then counts", () => {
    expect(bestTimeCards([window(["a", "b", "c"])], MEMBERS, NOW)[0].who).toBe("Everyone but Sam");
    expect(bestTimeCards([window(["a", "b"])], MEMBERS, NOW)[0].who).toBe("Everyone but Maya and Sam");
    expect(bestTimeCards([window(["a"])], MEMBERS, NOW)[0].who).toBe("1 free, 3 busy");
  });
  it("calls today 'Today' and other days by name, with the time span", () => {
    expect(bestTimeCards([window(["a", "b"], "2026-11-17")], MEMBERS, NOW)[0].when).toBe("Today · 7:00 to 9:00 PM");
    expect(bestTimeCards([window(["a", "b"], "2026-11-18")], MEMBERS, NOW)[0].when).toBe("Wed · 7:00 to 9:00 PM");
  });
  it("links Plan to the new-plan form with the suggested time", () => {
    const [c] = bestTimeCards([window(["a", "b"])], MEMBERS, NOW);
    expect(c.href).toBe("/plans/new?date=2026-11-18&start=19:00&end=21:00");
    expect(c.aria).toBe("Plan something Wed · 7:00 to 9:00 PM");
    expect(c.spoken).toBe("2 of 4 free, starting 7:00 PM");
  });
  it("is empty when there are no windows", () => {
    expect(bestTimeCards([], MEMBERS, NOW)).toEqual([]);
  });
});
