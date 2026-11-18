import { describe, expect, it } from "vitest";
import {
  buildList, enterChoice, homeOptionName, homeSubline, matchesQuery, moveActive, normalize, placeSubline, selectedAnnouncement, typedLabel,
  type HomeOption, type PlaceOption,
} from "@/lib/place-picker";

const place = (id: string, name: string, extra: Partial<PlaceOption> = {}): PlaceOption => ({ id, name, categories: ["coffee"], avgWalk: 0, counted: 0, closed: false, ...extra });
const home = (userId: string, name: string, label: string, extra: Partial<HomeOption> = {}): HomeOption => ({ userId, name, label, mine: false, avgWalk: 0, counted: 0, ...extra });

const PLACES = [place("coho", "CoHo", { categories: ["coffee", "food", "study"], avgWalk: 6, counted: 3 }), place("coupa", "Coupa Café", { avgWalk: 4, counted: 3 }), place("green", "Green Library", { categories: ["study"], avgWalk: 9, counted: 3 }), place("tree", "The Treehouse", { categories: ["food"] })];
const HOMES = [home("me", "Aydin", "Roble", { mine: true, avgWalk: 3, counted: 2 }), home("jo", "Jo", "Stern Hall", { avgWalk: 2, counted: 2 }), home("maya", "Maya", "Wilbur", { avgWalk: 7, counted: 2 })];

describe("normalize and matching", () => {
  it("ignores case, accents and extra spaces", () => {
    expect(normalize("  Café   Coupa ")).toBe("cafe coupa");
    expect(matchesQuery("Coupa Café", "cafe")).toBe(true);
    expect(matchesQuery("Coupa Café", "CAFÉ c")).toBe(false); // "cafe c" is not in "coupa cafe"
    expect(matchesQuery("Coupa Café", "pa caf")).toBe(true); // anywhere in the text
  });
  it("matches everything for an empty query", () => expect(matchesQuery("CoHo", "  ")).toBe(true));
});

describe("buildList", () => {
  it("filters places and friends' places together", () => {
    const l = buildList({ places: PLACES, homes: HOMES, query: "ro", byWalk: false });
    expect(l.places.map((p) => p.name)).toEqual([]);
    expect(l.homes.map((h) => h.userId)).toEqual(["me"]); // "Roble" matches the label
    const l2 = buildList({ places: PLACES, homes: HOMES, query: "co", byWalk: false });
    expect(l2.places.map((p) => p.name)).toEqual(["CoHo", "Coupa Café"]);
    expect(l2.homes.map((h) => h.userId)).toEqual([]);
  });
  it("matches a friend's place by 'Jo's place' or by their building", () => {
    expect(buildList({ places: [], homes: HOMES, query: "jo's", byWalk: false }).homes.map((h) => h.userId)).toEqual(["jo"]);
    expect(buildList({ places: [], homes: HOMES, query: "stern", byWalk: false }).homes.map((h) => h.userId)).toEqual(["jo"]);
    expect(buildList({ places: [], homes: HOMES, query: "my place", byWalk: false }).homes.map((h) => h.userId)).toEqual(["me"]);
  });
  it("sorts A to Z with no time set, and 'My place' stays first", () => {
    const l = buildList({ places: PLACES, homes: HOMES, query: "", byWalk: false });
    expect(l.places.map((p) => p.name)).toEqual(["CoHo", "Coupa Café", "Green Library", "The Treehouse"]);
    expect(l.homes.map((h) => h.userId)).toEqual(["me", "jo", "maya"]);
  });
  it("sorts by average walk when a time is set, unknown walks last, 'My place' still first", () => {
    const l = buildList({ places: PLACES, homes: HOMES, query: "", byWalk: true });
    expect(l.places.map((p) => p.name)).toEqual(["Coupa Café", "CoHo", "Green Library", "The Treehouse"]);
    expect(l.homes.map((h) => h.userId)).toEqual(["me", "jo", "maya"]);
    const l2 = buildList({ places: PLACES, homes: [home("a", "Zed", "Z", { avgWalk: 9, counted: 1 }), home("b", "Amy", "A", { avgWalk: 1, counted: 1 })], query: "", byWalk: true });
    expect(l2.homes.map((h) => h.userId)).toEqual(["b", "a"]);
  });
  it("offers 'Use' for any text that matches no option exactly", () => {
    expect(buildList({ places: PLACES, homes: HOMES, query: "the quad", byWalk: false }).showUse).toBe(true);
    expect(buildList({ places: PLACES, homes: HOMES, query: "co", byWalk: false }).showUse).toBe(true); // partial match isn't exact
    expect(buildList({ places: PLACES, homes: HOMES, query: "", byWalk: false }).showUse).toBe(false);
    expect(buildList({ places: PLACES, homes: HOMES, query: "   ", byWalk: false }).showUse).toBe(false);
  });
  it("does not offer 'Use' when the text is exactly an option's name (ignoring case and accents)", () => {
    expect(buildList({ places: PLACES, homes: HOMES, query: "coho", byWalk: false }).showUse).toBe(false);
    expect(buildList({ places: PLACES, homes: HOMES, query: "COUPA CAFE", byWalk: false }).showUse).toBe(false);
    expect(buildList({ places: PLACES, homes: HOMES, query: "jo's place", byWalk: false }).showUse).toBe(false);
  });
  it("always puts 'Use' last", () => {
    const l = buildList({ places: PLACES, homes: HOMES, query: "co", byWalk: false });
    expect(l.rows[l.rows.length - 1]).toEqual({ kind: "use" });
    expect(l.rows).toEqual([{ kind: "place", id: "coho" }, { kind: "place", id: "coupa" }, { kind: "use" }]);
  });
  it("is just 'Use' when nothing matches", () => {
    expect(buildList({ places: PLACES, homes: HOMES, query: "zzz", byWalk: false }).rows).toEqual([{ kind: "use" }]);
  });
});

describe("keyboard", () => {
  const list = buildList({ places: PLACES, homes: HOMES, query: "co", byWalk: false });
  it("Enter chooses the highlighted row", () => {
    expect(enterChoice(list, 0, "co")).toEqual({ kind: "place", id: "coho" });
    expect(enterChoice(list, 2, "co")).toEqual({ kind: "use" });
  });
  it("Enter with nothing highlighted uses the typed text, even when some options match", () => {
    expect(enterChoice(list, -1, "co")).toEqual({ kind: "use" });
  });
  it("Enter with nothing matching uses the typed text", () => {
    const none = buildList({ places: PLACES, homes: HOMES, query: "zzz", byWalk: false });
    expect(enterChoice(none, -1, "zzz")).toEqual({ kind: "use" });
  });
  it("Enter with no text chooses nothing", () => {
    expect(enterChoice(buildList({ places: PLACES, homes: HOMES, query: "", byWalk: false }), -1, "")).toBeNull();
  });
  it("arrow keys move the highlight without wrapping", () => {
    expect(moveActive(-1, 3, "ArrowDown")).toBe(0);
    expect(moveActive(-1, 3, "ArrowUp")).toBe(2);
    expect(moveActive(0, 3, "ArrowDown")).toBe(1);
    expect(moveActive(2, 3, "ArrowDown")).toBe(2);
    expect(moveActive(0, 3, "ArrowUp")).toBe(0);
    expect(moveActive(-1, 0, "ArrowDown")).toBe(-1);
  });
});

describe("wording", () => {
  it("writes the place line with every category and the walk", () => {
    expect(placeSubline(PLACES[0])).toBe("Coffee · Food · Study · about 6 min walk");
    expect(placeSubline(PLACES[3])).toBe("Food");
    expect(placeSubline({ ...PLACES[0], closed: true })).toBe("Coffee · Food · Study · about 6 min walk · closed then");
  });
  it("writes a friend's place line", () => {
    expect(homeSubline(HOMES[1])).toBe("Stern Hall · about 2 min walk");
    expect(homeSubline(home("x", "X", "Branner"))).toBe("Branner");
    expect(homeOptionName(HOMES[0])).toBe("My place");
    expect(homeOptionName(HOMES[2])).toBe("Maya's place");
  });
  it("writes the use row and the announcement", () => {
    expect(typedLabel("  the quad ")).toBe("Use “the quad”");
    expect(selectedAnnouncement("CoHo")).toBe("Selected CoHo");
  });
});
