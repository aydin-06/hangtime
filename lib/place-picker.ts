// The rules behind the plan form's "Where" box, with no UI in sight so they can be tested.
import { CATEGORY_BY_VALUE } from "@/lib/places";
import type { PlaceCategory } from "@/lib/types";

/** A map place as the picker lists it. `avgWalk`/`counted` come from the free people's home pins. */
export type PlaceOption = {
  id: string;
  name: string;
  categories: PlaceCategory[]; // main first
  avgWalk: number;
  counted: number; // how many home pins the walk is averaged over (0 = unknown)
  closed: boolean; // closed during the plan's time
};

/** A friend's place (home pin). */
export type HomeOption = {
  userId: string;
  name: string; // the member's name
  label: string; // the building name they gave their pin
  mine: boolean;
  avgWalk: number;
  counted: number;
  color?: string; // for the avatar
  avatarUrl?: string | null;
};

export type Row = { kind: "place"; id: string } | { kind: "home"; userId: string } | { kind: "use" };

export const homeOptionName = (h: Pick<HomeOption, "name" | "mine">) => (h.mine ? "My place" : `${h.name}'s place`);

/** Lower-case, accents removed, spaces collapsed: "Café  Coupa" and "cafe coupa" are the same. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Matches anywhere in the text, ignoring case and accents. An empty query matches everything. */
export const matchesQuery = (text: string, query: string) => normalize(text).includes(normalize(query));

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

/** With a time set: shortest average walk first (unknown walks last, by name). Otherwise: A to Z. */
function sortPlaces(list: PlaceOption[], byWalk: boolean): PlaceOption[] {
  const out = [...list];
  if (!byWalk) return out.sort(byName);
  return out.sort((a, b) => {
    if ((a.counted > 0) !== (b.counted > 0)) return a.counted > 0 ? -1 : 1;
    return a.avgWalk - b.avgWalk || byName(a, b);
  });
}

/** Same for friends' places, except "My place" is always first. */
function sortHomes(list: HomeOption[], byWalk: boolean): HomeOption[] {
  const named = (h: HomeOption) => ({ ...h, name: homeOptionName(h) });
  const out = [...list];
  out.sort((a, b) => {
    if (a.mine !== b.mine) return a.mine ? -1 : 1;
    if (byWalk) {
      if ((a.counted > 0) !== (b.counted > 0)) return a.counted > 0 ? -1 : 1;
      if (a.avgWalk !== b.avgWalk) return a.avgWalk - b.avgWalk;
    }
    return byName(named(a), named(b));
  });
  return out;
}

export type PickerList = {
  places: PlaceOption[];
  homes: HomeOption[];
  /** The "Use “text”" row: shown when there is text and no option's name matches it exactly. */
  showUse: boolean;
  /** Every row in the order the arrow keys walk them (places, friends' places, then "Use"). */
  rows: Row[];
};

/** What the open list shows for the text typed so far. */
export function buildList(input: { places: PlaceOption[]; homes: HomeOption[]; query: string; byWalk: boolean }): PickerList {
  const q = input.query;
  const places = sortPlaces(input.places.filter((p) => matchesQuery(p.name, q)), input.byWalk);
  const homes = sortHomes(
    input.homes.filter((h) => matchesQuery(`${homeOptionName(h)} ${h.label}`, q)),
    input.byWalk,
  );
  const text = q.trim();
  const exact = normalize(text);
  const showUse =
    text.length > 0 &&
    !input.places.some((p) => normalize(p.name) === exact) &&
    !input.homes.some((h) => normalize(homeOptionName(h)) === exact);
  const rows: Row[] = [
    ...places.map((p): Row => ({ kind: "place", id: p.id })),
    ...homes.map((h): Row => ({ kind: "home", userId: h.userId })),
    ...(showUse ? [{ kind: "use" } as Row] : []),
  ];
  return { places, homes, showUse, rows };
}

/**
 * What Enter chooses. A highlighted row wins. With nothing highlighted, Enter uses the typed text as it is,
 * so nobody has to hunt for a separate box; with no text, it chooses nothing.
 */
export function enterChoice(list: PickerList, activeIndex: number, query: string): Row | null {
  if (activeIndex >= 0 && activeIndex < list.rows.length) return list.rows[activeIndex];
  return query.trim().length > 0 ? { kind: "use" } : null;
}

/** Moves the highlight with the arrow keys: from nothing, Down goes to the first and Up to the last; no wrap. */
export function moveActive(current: number, count: number, key: "ArrowDown" | "ArrowUp"): number {
  if (count === 0) return -1;
  if (current < 0) return key === "ArrowDown" ? 0 : count - 1;
  return Math.min(count - 1, Math.max(0, current + (key === "ArrowDown" ? 1 : -1)));
}

/** The muted line under a place: "Coffee · Food · Study · about 6 min walk" (and " · closed then"). */
export function placeSubline(p: PlaceOption): string {
  const parts = p.categories.map((c) => CATEGORY_BY_VALUE[c].label);
  if (p.counted > 0) parts.push(`about ${p.avgWalk} min walk`);
  return parts.join(" · ") + (p.closed ? " · closed then" : "");
}

/** The muted line under a friend's place: their building name, and the walk when it is known. */
export function homeSubline(h: HomeOption): string {
  return h.counted > 0 ? `${h.label} · about ${h.avgWalk} min walk` : h.label;
}

export const NOT_ON_MAP = "Not on the map yet";
export const typedLabel = (text: string) => `Use “${text.trim()}”`;
export const selectedAnnouncement = (name: string) => `Selected ${name}`;

/** What the plan's location currently is, as the picker sees it. */
export type Choice =
  | { kind: "place"; id: string }
  | { kind: "home"; userId: string }
  | { kind: "text"; text: string }
  | null;

/** A stable key for a row, for element ids and highlighting. */
export const rowKey = (r: Row) => (r.kind === "place" ? `place-${r.id}` : r.kind === "home" ? `home-${r.userId}` : "use");

/** The text that goes back into the box when someone presses "Change". */
export function choiceText(c: Choice, places: PlaceOption[], homes: HomeOption[]): string {
  if (!c) return "";
  if (c.kind === "text") return c.text;
  if (c.kind === "place") return places.find((p) => p.id === c.id)?.name ?? "";
  const h = homes.find((x) => x.userId === c.userId);
  return h ? homeOptionName(h) : "";
}
