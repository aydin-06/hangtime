import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_COLOR, PLAN_COLORS, PLAN_COLOR_KEYS, contrastRatio, planColor } from "@/lib/colors";

describe("PLAN_COLORS", () => {
  it("has exactly the six keys the database allows, terracotta first", () => {
    expect(PLAN_COLOR_KEYS).toEqual(["terracotta", "blue", "purple", "rose", "indigo", "brown"]);
    expect(DEFAULT_PLAN_COLOR).toBe("terracotta");
  });
  it("white text passes 4.5:1 on every solid colour", () => {
    for (const key of PLAN_COLOR_KEYS) expect(contrastRatio("#FFFFFF", PLAN_COLORS[key].solid), key).toBeGreaterThanOrEqual(4.5);
  });
  it("each ink is readable on white (proposed plan titles)", () => {
    for (const key of PLAN_COLOR_KEYS) expect(contrastRatio("#FFFFFF", PLAN_COLORS[key].ink), key).toBeGreaterThanOrEqual(4.5);
  });
  it("no plan colour is green", () => {
    for (const key of PLAN_COLOR_KEYS) {
      const n = parseInt(PLAN_COLORS[key].solid.slice(1), 16);
      const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      expect(g > r && g > b, key).toBe(false);
    }
  });
  it("planColor falls back to terracotta for unknown or missing keys", () => {
    expect(planColor("blue").solid).toBe("#3F6BA3");
    expect(planColor("neon").solid).toBe("#C2552D");
    expect(planColor(null).solid).toBe("#C2552D");
    expect(planColor(undefined).solid).toBe("#C2552D");
  });
});

describe("contrastRatio", () => {
  it("is 21 for black on white and 1 for identical colours", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
    expect(contrastRatio("#C2552D", "#C2552D")).toBeCloseTo(1, 5);
  });
});
