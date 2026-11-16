import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREFS,
  defaultMinFree,
  effectiveMinFree,
  everythingHidden,
  isFaded,
  parsePrefs,
  peopleLabel,
  sliderLabel,
  visiblePlansFor,
} from "@/lib/calendar-prefs";

describe("parsePrefs", () => {
  it("falls back to the defaults when nothing is saved or it is not valid JSON", () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(undefined)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("{not json")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("[1,2]")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("42")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("null")).toEqual(DEFAULT_PREFS);
  });
  it("starts with everything on, the slider unmoved, and the week view", () => {
    expect(DEFAULT_PREFS).toEqual({ free: true, confirmed: true, proposed: true, minFree: null, mode: "week" });
  });
  it("reads a valid saved value", () => {
    const raw = JSON.stringify({ free: false, confirmed: true, proposed: false, minFree: 4, mode: "day" });
    expect(parsePrefs(raw)).toEqual({ free: false, confirmed: true, proposed: false, minFree: 4, mode: "day" });
  });
  it("replaces only the invalid fields with defaults", () => {
    const raw = JSON.stringify({ free: "yes", confirmed: false, proposed: 1, minFree: 2.5, mode: "month" });
    expect(parsePrefs(raw)).toEqual({ free: true, confirmed: false, proposed: true, minFree: null, mode: "week" });
  });
  it("rejects slider values that make no sense", () => {
    for (const bad of [0, -3, 1.5, 9999, "5", null]) {
      expect(parsePrefs(JSON.stringify({ minFree: bad })).minFree).toBeNull();
    }
  });
});

describe("slider", () => {
  it("defaults to half of the included people, rounded up", () => {
    expect(defaultMinFree(10)).toBe(5);
    expect(defaultMinFree(9)).toBe(5);
    expect(defaultMinFree(2)).toBe(1);
    expect(defaultMinFree(1)).toBe(1);
    expect(defaultMinFree(0)).toBe(1);
  });
  it("uses the default until the slider has been moved", () => {
    expect(effectiveMinFree(null, 8)).toBe(4);
    expect(effectiveMinFree(6, 8)).toBe(6);
  });
  it("lowers a saved value to the group's size when the People filter shrinks the group", () => {
    expect(effectiveMinFree(7, 4)).toBe(4);
    expect(effectiveMinFree(7, 1)).toBe(1);
    expect(effectiveMinFree(1, 4)).toBe(1);
    expect(effectiveMinFree(7, 0)).toBe(1);
  });
  it("reads 'N+ free', or 'Everyone' at the top of the range", () => {
    expect(sliderLabel(5, 10)).toBe("5+ free");
    expect(sliderLabel(1, 10)).toBe("1+ free");
    expect(sliderLabel(10, 10)).toBe("Everyone");
    expect(sliderLabel(1, 1)).toBe("Everyone");
  });
  it("fades a tile when fewer people are free than the slider's value", () => {
    expect(isFaded(3, 5)).toBe(true);
    expect(isFaded(5, 5)).toBe(false);
    expect(isFaded(8, 5)).toBe(false);
  });
});

describe("People button", () => {
  it("says People for everyone and People (N) when limited", () => {
    expect(peopleLabel(0, 10)).toBe("People");
    expect(peopleLabel(10, 10)).toBe("People");
    expect(peopleLabel(4, 10)).toBe("People (4)");
    expect(peopleLabel(1, 10)).toBe("People (1)");
  });
});

describe("plan filters", () => {
  const plans = [
    { id: "a", status: "confirmed" as const },
    { id: "b", status: "proposed" as const },
    { id: "c", status: "confirmed" as const },
  ];
  it("shows both types when both are on", () => {
    expect(visiblePlansFor(plans, { confirmed: true, proposed: true }).map((p) => p.id)).toEqual(["a", "b", "c"]);
  });
  it("hides a type when it is off, and then it no longer hides free time", () => {
    expect(visiblePlansFor(plans, { confirmed: true, proposed: false }).map((p) => p.id)).toEqual(["a", "c"]);
    expect(visiblePlansFor(plans, { confirmed: false, proposed: true }).map((p) => p.id)).toEqual(["b"]);
    expect(visiblePlansFor(plans, { confirmed: false, proposed: false })).toEqual([]);
  });
  it("knows when everything is hidden", () => {
    expect(everythingHidden({ free: false, confirmed: false, proposed: false })).toBe(true);
    expect(everythingHidden({ free: true, confirmed: false, proposed: false })).toBe(false);
    expect(everythingHidden({ free: false, confirmed: true, proposed: false })).toBe(false);
  });
});
