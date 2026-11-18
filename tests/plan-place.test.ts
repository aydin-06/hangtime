import { describe, expect, it } from "vitest";
import { matchLine, mayDeleteOnUndo, milesBetween, needsPlacePrompt, placeNear, withMiles } from "@/lib/plan-place";

const plan = {
  created_by: "me",
  status: "confirmed",
  place_id: null,
  home_user_id: null,
  custom_location: "Boba Guys",
  place_prompt_done_at: null,
};

describe("needsPlacePrompt", () => {
  it("is true for the creator of a confirmed plan with a typed-in location", () => {
    expect(needsPlacePrompt(plan, "me")).toBe(true);
  });
  it("is false for anyone but the creator", () => {
    expect(needsPlacePrompt(plan, "someone-else")).toBe(false);
  });
  it("is false for proposed and cancelled plans", () => {
    expect(needsPlacePrompt({ ...plan, status: "proposed" }, "me")).toBe(false);
    expect(needsPlacePrompt({ ...plan, status: "cancelled" }, "me")).toBe(false);
  });
  it("is false when the plan already has a map place, or is at someone's home", () => {
    expect(needsPlacePrompt({ ...plan, place_id: "p1" }, "me")).toBe(false);
    expect(needsPlacePrompt({ ...plan, home_user_id: "u1" }, "me")).toBe(false);
  });
  it("is false with no typed location, or only spaces", () => {
    expect(needsPlacePrompt({ ...plan, custom_location: null }, "me")).toBe(false);
    expect(needsPlacePrompt({ ...plan, custom_location: "   " }, "me")).toBe(false);
  });
  it("is false once it was added or dismissed", () => {
    expect(needsPlacePrompt({ ...plan, place_prompt_done_at: "2026-11-18T00:00:00Z" }, "me")).toBe(false);
  });
  it("treats a missing column (not migrated yet) as not done", () => {
    const { place_prompt_done_at: _omit, ...rest } = plan;
    void _omit;
    expect(needsPlacePrompt(rest, "me")).toBe(true);
  });
});

describe("placeNear", () => {
  const places = [
    { id: "far", lat: 37.4275, lng: -122.1697 },
    { id: "close", lat: 37.43, lng: -122.17 },
  ];
  it("links to a place within 75 m", () => {
    // About 50 m north of "close".
    expect(placeNear(places, { lat: 37.43045, lng: -122.17 })?.id).toBe("close");
  });
  it("does not link to a place 100 m away", () => {
    expect(placeNear(places, { lat: 37.4309, lng: -122.17 })).toBeNull(); // about 100 m
  });
  it("picks the nearest when two are in range", () => {
    const two = [
      { id: "a", lat: 37.43, lng: -122.17 },
      { id: "b", lat: 37.43035, lng: -122.17 },
    ];
    expect(placeNear(two, { lat: 37.43032, lng: -122.17 })?.id).toBe("b");
  });
  it("is null with no places", () => {
    expect(placeNear([], { lat: 1, lng: 1 })).toBeNull();
  });
});

describe("distances", () => {
  it("rounds miles to one decimal", () => {
    // 0.02 degrees of latitude is about 1.38 miles.
    expect(milesBetween({ lat: 37.4, lng: -122 }, { lat: 37.42, lng: -122 })).toBe(1.4);
    expect(milesBetween({ lat: 37.4, lng: -122 }, { lat: 37.4, lng: -122 })).toBe(0);
  });
  it("describes a match with its address and distance", () => {
    const [m] = withMiles([{ name: "Boba Guys", detail: "855 El Camino Real, Palo Alto", lat: 37.42, lng: -122 }], { lat: 37.4, lng: -122 });
    expect(m).toMatchObject({ name: "Boba Guys", address: "855 El Camino Real, Palo Alto", miles: 1.4 });
    expect(matchLine(m)).toBe("855 El Camino Real, Palo Alto · 1.4 mi away");
    expect(matchLine({ address: "", miles: 0.3 })).toBe("0.3 mi away");
  });
});

describe("mayDeleteOnUndo", () => {
  const base = {
    created: true,
    placeCreatedBy: "me",
    callerId: "me",
    placeCreatedAt: "2026-11-18T10:00:00Z",
    now: new Date("2026-11-18T10:05:00Z"),
    otherPlans: 0,
    posts: 0,
  };
  it("deletes a fresh place this flow made and nothing else uses", () => {
    expect(mayDeleteOnUndo(base)).toBe(true);
  });
  it("keeps a place the flow only linked to", () => {
    expect(mayDeleteOnUndo({ ...base, created: false })).toBe(false);
  });
  it("keeps a place someone else made", () => {
    expect(mayDeleteOnUndo({ ...base, placeCreatedBy: "other" })).toBe(false);
  });
  it("keeps a place that is 10 minutes old or more", () => {
    expect(mayDeleteOnUndo({ ...base, now: new Date("2026-11-18T10:10:00Z") })).toBe(false);
    expect(mayDeleteOnUndo({ ...base, now: new Date("2026-11-18T10:09:59Z") })).toBe(true);
  });
  it("keeps a place another plan or a post uses", () => {
    expect(mayDeleteOnUndo({ ...base, otherPlans: 1 })).toBe(false);
    expect(mayDeleteOnUndo({ ...base, posts: 1 })).toBe(false);
  });
});
