import { describe, expect, it } from "vitest";
import { CATEGORY_VALUES, MAX_CATEGORIES, categoryText, matchesAnyCategory, placeCategories, toggleCategory } from "@/lib/places";
import type { PlaceCategory } from "@/lib/types";

const coho = { category: "coffee" as PlaceCategory, categories: ["coffee", "food", "study"] as PlaceCategory[] };

describe("placeCategories", () => {
  it("lists every category, main first", () => expect(placeCategories(coho)).toEqual(["coffee", "food", "study"]));
  it("falls back to the main category for a place without a list", () => {
    expect(placeCategories({ category: "food" })).toEqual(["food"]);
    expect(placeCategories({ category: "food", categories: [] })).toEqual(["food"]);
    expect(placeCategories({ category: "food", categories: null })).toEqual(["food"]);
  });
});

describe("map filter", () => {
  it("shows everything when no category is on", () => expect(matchesAnyCategory(coho, [])).toBe(true));
  it("shows a place when ANY of its categories is on", () => {
    expect(matchesAnyCategory(coho, ["study"])).toBe(true);
    expect(matchesAnyCategory(coho, ["outdoors", "food"])).toBe(true);
    expect(matchesAnyCategory(coho, ["coffee"])).toBe(true);
  });
  it("hides it when none of its categories is on", () => {
    expect(matchesAnyCategory(coho, ["outdoors"])).toBe(false);
    expect(matchesAnyCategory(coho, ["sports", "games"])).toBe(false);
  });
});

describe("categoryText", () => {
  it("joins every category with dots, main first", () => expect(categoryText(coho)).toBe("Coffee · Food · Study"));
  it("is one label for a one-category place", () => expect(categoryText({ category: "late_night" })).toBe("Late night"));
});

describe("toggleCategory (the form's chips)", () => {
  it("keeps the order chosen, so the first chosen is the main one", () => {
    let s: PlaceCategory[] = [];
    s = toggleCategory(s, "study");
    s = toggleCategory(s, "food");
    s = toggleCategory(s, "coffee");
    expect(s).toEqual(["study", "food", "coffee"]);
    expect(s[0]).toBe("study");
  });
  it("turning off the main one makes the next chosen one main", () => {
    expect(toggleCategory(["study", "food", "coffee"], "study")).toEqual(["food", "coffee"]);
  });
  it("turning off a later one keeps the main one", () => {
    expect(toggleCategory(["study", "food", "coffee"], "food")).toEqual(["study", "coffee"]);
  });
  it("can end empty (the form then disables Save)", () => expect(toggleCategory(["food"], "food")).toEqual([]));
  it("never goes past eight", () => {
    expect(CATEGORY_VALUES).toHaveLength(MAX_CATEGORIES);
    expect(toggleCategory([...CATEGORY_VALUES], "food")).toHaveLength(MAX_CATEGORIES - 1); // toggling an existing one off
  });
});

import { categoriesSchema } from "@/lib/place-schema";

describe("categoriesSchema (server validation)", () => {
  it("accepts one to eight known categories in any order", () => {
    expect(categoriesSchema.parse(["coffee"])).toEqual(["coffee"]);
    expect(categoriesSchema.parse(["study", "food", "coffee"])).toEqual(["study", "food", "coffee"]);
    expect(categoriesSchema.parse([...CATEGORY_VALUES])).toHaveLength(8);
  });
  it("requires at least one", () => {
    const r = categoriesSchema.safeParse([]);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe("Pick at least one category.");
  });
  it("refuses an unknown category, a repeat, and more than eight", () => {
    expect(categoriesSchema.safeParse(["pizza"]).success).toBe(false);
    expect(categoriesSchema.safeParse(["food", "food"]).success).toBe(false);
    expect(categoriesSchema.safeParse([...CATEGORY_VALUES, "food"]).success).toBe(false);
    expect(categoriesSchema.safeParse("food").success).toBe(false);
  });
});
