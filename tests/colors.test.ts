import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_COLOR, PLAN_COLORS, PLAN_COLOR_KEYS, contrastRatio, planColor } from "@/lib/colors";

describe("PLAN_COLORS", () => {
  it("has exactly the six keys the database allows, terracotta first", () => {
    expect(PLAN_COLOR_KEYS).toEqual(["terracotta", "blue", "purple", "rose", "indigo", "brown"]);
    expect(DEFAULT_PLAN_COLOR).toBe("terracotta");
  });
  it("the text on each solid colour (onSolid) passes 4.5:1", () => {
    for (const key of PLAN_COLOR_KEYS) expect(contrastRatio(PLAN_COLORS[key].onSolid, PLAN_COLORS[key].solid), key).toBeGreaterThanOrEqual(4.5);
  });
  it("coral carries deep sea text, never white; every other colour carries white", () => {
    expect(PLAN_COLORS.terracotta.onSolid).toBe("#0C3643"); // deep sea, one shade darker so small text clears 4.5:1
    expect(contrastRatio("#FFFFFF", PLAN_COLORS.terracotta.solid)).toBeLessThan(4.5);
    for (const key of PLAN_COLOR_KEYS.filter((k) => k !== "terracotta")) expect(PLAN_COLORS[key].onSolid, key).toBe("#FFFFFF");
  });
  it("each ink is readable on white and on shell (proposed plan titles)", () => {
    for (const key of PLAN_COLOR_KEYS) {
      expect(contrastRatio("#FFFFFF", PLAN_COLORS[key].ink), key).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio("#FFFDF7", PLAN_COLORS[key].ink), key).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("matches the Tide Poster values, with brown now Palm", () => {
    expect(PLAN_COLORS.terracotta).toMatchObject({ label: "Coral", solid: "#FF6B4A" });
    expect(PLAN_COLORS.brown).toMatchObject({ label: "Palm", solid: "#287A4C" });
  });
  it("planColor falls back to coral for unknown or missing keys", () => {
    expect(planColor("blue").solid).toBe("#2F6FB3");
    expect(planColor("neon").solid).toBe("#FF6B4A");
    expect(planColor(null).solid).toBe("#FF6B4A");
    expect(planColor(undefined).solid).toBe("#FF6B4A");
  });
});

describe("contrastRatio", () => {
  it("is 21 for black on white and 1 for identical colours", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
    expect(contrastRatio("#FF6B4A", "#FF6B4A")).toBeCloseTo(1, 5);
  });
});
