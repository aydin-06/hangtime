import { describe, expect, it } from "vitest";
import { meHref, meRedirectFor } from "@/lib/schedule-links";

describe("meHref", () => {
  it("is just /schedule/me for the defaults (Manual adjust, Manual mode, this week)", () => {
    expect(meHref()).toBe("/schedule/me");
    expect(meHref({ tab: "manual" })).toBe("/schedule/me");
  });
  it("keeps the other tabs, weekly mode and a week", () => {
    expect(meHref({ tab: "link" })).toBe("/schedule/me?tab=link");
    expect(meHref({ tab: "file" })).toBe("/schedule/me?tab=file");
    expect(meHref({ tab: "screenshot" })).toBe("/schedule/me?tab=screenshot");
    expect(meHref({ tab: "manual", mode: "weekly" })).toBe("/schedule/me?mode=weekly");
    expect(meHref({ tab: "manual", week: "2026-11-23" })).toBe("/schedule/me?week=2026-11-23");
    expect(meHref({ tab: "link", week: "2026-11-23" })).toBe("/schedule/me?tab=link&week=2026-11-23");
  });
  it("drops anything it doesn't understand", () => {
    expect(meHref({ tab: "evil", mode: "x", week: "tomorrow" })).toBe("/schedule/me");
    expect(meHref({ tab: "https://evil.example", week: "2026-11-23&next=//evil" })).toBe("/schedule/me");
  });
});

describe("meRedirectFor (old /schedule?view=mine links)", () => {
  it("keeps tab, mode and week", () => {
    expect(meRedirectFor({ view: "mine", tab: "link" })).toBe("/schedule/me?tab=link");
    expect(meRedirectFor({ view: "mine", tab: "manual", mode: "weekly" })).toBe("/schedule/me?mode=weekly");
    expect(meRedirectFor({ view: "mine", week: "2026-11-30" })).toBe("/schedule/me?week=2026-11-30");
  });
  it("is plain /schedule/me with nothing to keep", () => {
    expect(meRedirectFor({ view: "mine" })).toBe("/schedule/me");
  });
  it("takes the first value of a repeated parameter and never passes other parameters on", () => {
    expect(meRedirectFor({ view: "mine", tab: ["file", "link"], next: "//evil" })).toBe("/schedule/me?tab=file");
  });
});
