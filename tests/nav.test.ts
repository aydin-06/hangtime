import { describe, expect, it } from "vitest";
import { closeTarget, isAccountPath, isBannerPage, isHomePath, isMySchedulePath, isSchedulerPath, nextHistory, SCHEDULER_LINKS, sectionActive, showSchedulerTabs, showsAskBar, within } from "@/lib/nav";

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
  it("show on exactly the four tab pages", () => {
    for (const p of ["/scheduler", "/schedule", "/map", "/ask"]) expect(showSchedulerTabs(p)).toBe(true);
  });
  it("are absent on new plan, plan detail, My schedule and everything else", () => {
    for (const p of ["/plans/new", "/plans/5c6e3473", "/schedule/me", "/", "/trips", "/settings", "/scheduler/x"]) expect(showSchedulerTabs(p)).toBe(false);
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

describe("the four Scheduler sections", () => {
  it("are Overview, Plan, Map and Ask, in that order, at /scheduler, /schedule, /map and /ask", () => {
    expect(SCHEDULER_LINKS.map((l) => [l.href, l.label])).toEqual([
      ["/scheduler", "Overview"],
      ["/schedule", "Plan"],
      ["/map", "Map"],
      ["/ask", "Ask"],
    ]);
  });
  it("show the phone tab row on exactly those four addresses", () => {
    for (const l of SCHEDULER_LINKS) expect(showSchedulerTabs(l.href)).toBe(true);
    for (const p of ["/plans", "/plans/new", "/plans/abc", "/schedule/me", "/"]) expect(showSchedulerTabs(p)).toBe(false);
  });
  it("light Overview on /scheduler and /plans (and the plan pages under it), not on /schedule", () => {
    for (const p of ["/scheduler", "/plans", "/plans/new", "/plans/abc"]) expect(sectionActive(p, "/scheduler")).toBe(true);
    expect(sectionActive("/schedule", "/scheduler")).toBe(false);
    expect(sectionActive("/map", "/scheduler")).toBe(false);
  });
  it("light Plan on exactly /schedule, so My schedule does not light it", () => {
    expect(sectionActive("/schedule", "/schedule")).toBe(true);
    expect(sectionActive("/schedule/me", "/schedule")).toBe(false);
    expect(sectionActive("/scheduler", "/schedule")).toBe(false);
  });
  it("light Map and Ask on their pages and below", () => {
    expect(sectionActive("/map", "/map")).toBe(true);
    expect(sectionActive("/ask", "/ask")).toBe(true);
    expect(sectionActive("/ask", "/map")).toBe(false);
  });
  it("leave no section lit on My schedule, while the Scheduler as a whole stays active", () => {
    expect(SCHEDULER_LINKS.some((l) => sectionActive("/schedule/me", l.href))).toBe(false);
    expect(isSchedulerPath("/schedule/me")).toBe(true);
  });
  it("keep the Scheduler active on every Scheduler address, including the plan pages", () => {
    for (const p of ["/scheduler", "/schedule", "/schedule/me", "/plans", "/plans/new", "/plans/abc", "/map", "/ask"]) expect(isSchedulerPath(p)).toBe(true);
    for (const p of ["/", "/trips", "/scrapbook", "/settings"]) expect(isSchedulerPath(p)).toBe(false);
  });
});
