import { describe, expect, it } from "vitest";
import { isCalendarSource, isTourCard, stageState, startingName, stepFor } from "@/lib/onboarding";

describe("startingName", () => {
  it("uses the first name the sign-in provider gave", () => {
    expect(startingName({ email: "x@y.com", user_metadata: { given_name: "Aydin" } })).toBe("Aydin");
    expect(startingName({ email: "x@y.com", user_metadata: { full_name: "Sam Rivera" } })).toBe("Sam");
    expect(startingName({ email: "x@y.com", user_metadata: { name: "  Jo   Lee " } })).toBe("Jo");
  });
  it("falls back to the part of the email before the @, cut to 30 characters", () => {
    expect(startingName({ email: "jane.doe@example.com" })).toBe("jane.doe");
    expect(startingName({ email: `${"a".repeat(40)}@x.com` })).toHaveLength(30);
  });
  it("falls back to Friend", () => {
    expect(startingName(null)).toBe("Friend");
    expect(startingName({})).toBe("Friend");
    expect(startingName({ email: "@x.com" })).toBe("Friend");
    expect(startingName({ email: 5, user_metadata: { given_name: 7 } })).toBe("Friend");
  });
});

describe("steps: back, skip and stage", () => {
  it("has no Back or Skip on Name", () => {
    expect(stepFor("/welcome/name")).toEqual({ stage: 0, back: null, skip: null });
  });
  it("sends Skip to the next stage, never to the end", () => {
    expect(stepFor("/welcome/photo")?.skip).toBe("/welcome/home");
    expect(stepFor("/welcome/home")?.skip).toBe("/welcome/calendar");
    expect(stepFor("/welcome/calendar")?.skip).toBe("/welcome/tour/1");
    for (const s of ["google", "apple", "outlook", "screenshot", "paint"]) expect(stepFor(`/welcome/calendar/${s}`)?.skip).toBe("/welcome/tour/1");
    for (const n of [1, 2, 3]) expect(stepFor(`/welcome/tour/${n}`)?.skip).toBe("/welcome/done");
  });
  it("has no Skip on Calendar added", () => {
    expect(stepFor("/welcome/calendar/done")).toEqual({ stage: 2, back: "/welcome/calendar", skip: null });
  });
  it("walks Back one step at a time", () => {
    expect(stepFor("/welcome/photo")?.back).toBe("/welcome/name");
    expect(stepFor("/welcome/home")?.back).toBe("/welcome/photo");
    expect(stepFor("/welcome/calendar")?.back).toBe("/welcome/home");
    expect(stepFor("/welcome/calendar/google")?.back).toBe("/welcome/calendar");
    expect(stepFor("/welcome/tour/1")?.back).toBe("/welcome/calendar");
    expect(stepFor("/welcome/tour/3")?.back).toBe("/welcome/tour/2");
  });
  it("puts each step in its stage; Done has no bar", () => {
    expect([stepFor("/welcome/name")?.stage, stepFor("/welcome/photo")?.stage, stepFor("/welcome/home")?.stage]).toEqual([0, 0, 1]);
    expect([stepFor("/welcome/calendar")?.stage, stepFor("/welcome/calendar/done")?.stage, stepFor("/welcome/tour/2")?.stage]).toEqual([2, 2, 3]);
    expect(stepFor("/welcome/done")?.stage).toBeNull();
  });
  it("knows nothing about unknown pages", () => {
    expect(stepFor("/welcome/nope")).toBeNull();
    expect(stepFor("/welcome/calendar/yahoo")).toBeNull();
    expect(stepFor("/welcome/tour/4")).toBeNull();
    expect(isCalendarSource("google")).toBe(true);
    expect(isCalendarSource("yahoo")).toBe(false);
    expect(isTourCard("2")).toBe(true);
    expect(isTourCard("02")).toBe(false);
    expect(isTourCard("x")).toBe(false);
  });
});

describe("stageState", () => {
  it("marks finished parts, the current part and later ones", () => {
    expect([0, 1, 2, 3].map((i) => stageState(i, 2))).toEqual(["done", "done", "current", "later"]);
    expect(stageState(0, null)).toBe("later");
  });
});
