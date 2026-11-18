import { describe, expect, it } from "vitest";
import { closeTarget, isAccountPath, isBannerPage, isHomePath, isMySchedulePath, isSchedulerPath, nextHistory, showSchedulerTabs, showsAskBar, within } from "@/lib/nav";

describe("path matching", () => {
  it("does not let /schedule match /scheduler", () => {
    expect(within("/scheduler", "/schedule")).toBe(false);
    expect(within("/schedule", "/schedule")).toBe(true);
    expect(within("/plans/abc", "/plans")).toBe(true);
  });
  it("knows the Scheduler and Home sections", () => {
    for (const p of ["/scheduler", "/plans", "/plans/new", "/plans/x", "/schedule", "/map", "/ask"]) expect(isSchedulerPath(p)).toBe(true);
    for (const p of ["/", "/trips", "/scrapbook", "/settings"]) expect(isSchedulerPath(p)).toBe(false);
    for (const p of ["/", "/posts/new", "/posts/abc", "/wall/edit"]) expect(isHomePath(p)).toBe(true);
    expect(isHomePath("/scrapbook")).toBe(false);
  });
});

describe("Scheduler tabs", () => {
  it("show on exactly the five Scheduler pages", () => {
    for (const p of ["/scheduler", "/plans", "/schedule", "/map", "/ask"]) expect(showSchedulerTabs(p)).toBe(true);
  });
  it("are absent on new plan, plan detail and everything else", () => {
    for (const p of ["/plans/new", "/plans/5c6e3473", "/", "/trips", "/settings", "/scheduler/x"]) expect(showSchedulerTabs(p)).toBe(false);
  });
  it("treats plan detail, not new plan, as the banner page", () => {
    expect(isBannerPage("/plans/5c6e3473")).toBe(true);
    expect(isBannerPage("/plans/new")).toBe(false);
    expect(isBannerPage("/plans")).toBe(false);
  });
});

describe("account pages", () => {
  it("cover settings and the pages under it", () => {
    expect(isAccountPath("/settings")).toBe(true);
    expect(isAccountPath("/settings/suggestions")).toBe(true);
    expect(isAccountPath("/settingsx")).toBe(false);
    expect(isAccountPath("/")).toBe(false);
  });
});

describe("close X history", () => {
  it("goes Home when this tab has seen no earlier page", () => {
    let s = { current: null as string | null, previous: null as string | null };
    s = nextHistory(s, "/settings");
    expect(closeTarget(s.previous)).toBe("/");
  });
  it("goes back after an in-app navigation", () => {
    let s = { current: null as string | null, previous: null as string | null };
    s = nextHistory(s, "/trips");
    s = nextHistory(s, "/settings");
    expect(s.previous).toBe("/trips");
    expect(closeTarget(s.previous)).toBe("back");
  });
  it("is unchanged by a re-render on the same path, and by a reload", () => {
    const a = nextHistory({ current: "/trips", previous: null }, "/settings");
    expect(nextHistory(a, "/settings")).toEqual(a);
  });
});

describe("My schedule", () => {
  it("is /schedule/me and anything under it, and nothing else", () => {
    expect(isMySchedulePath("/schedule/me")).toBe(true);
    expect(isMySchedulePath("/schedule/me/x")).toBe(true);
    for (const p of ["/schedule", "/scheduler", "/schedule/mean", "/settings"]) expect(isMySchedulePath(p)).toBe(false);
  });
  it("still counts as a Scheduler address (the bottom bar's Scheduler item stays active) but shows no tab row", () => {
    expect(isSchedulerPath("/schedule/me")).toBe(true);
    expect(showSchedulerTabs("/schedule/me")).toBe(false);
  });
});

describe("Ask pill in the phone bottom bar", () => {
  it("is part of the bottom bar on the Overview only", () => {
    expect(showsAskBar("/scheduler")).toBe(true);
    for (const p of ["/", "/ask", "/plans", "/schedule", "/trips", "/scheduler/x"]) expect(showsAskBar(p)).toBe(false);
  });
});
