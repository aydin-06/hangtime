// Pure logic for the group calendar. It only groups and positions results that lib/availability.ts
// has already computed; it never decides who is free. Spec: Group Calendar Redesign Build Plan,
// sections 4 and 6.
import type { SlotAvailability } from "@/lib/availability";
import { GRID_END_MIN, GRID_START_MIN, addDaysKey, ptDateKey, ptMinutes, ptToDate } from "@/lib/time";

// ---- Free blocks (section 4) ----------------------------------------------------------------------

export type FreeBlock = {
  dateKey: string; // yyyy-MM-dd, Pacific
  startMin: number; // minutes from midnight
  endMin: number;
  freeIds: string[]; // who is free for the whole block
  busy: SlotAvailability["busy"]; // from the block's first slot, for the detail sheet
};

export type Interval = { start: Date; end: Date };

const sameSet = (a: string[], b: string[]) => {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((x) => set.has(x));
};

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && aEnd > bStart;

/**
 * One block per unbroken stretch within a day where exactly the same people are free.
 *
 * 1. Slots overlapping any `hiddenBy` interval are dropped, even partly (plans hide the free time
 *    under them), and so are slots where nobody is free.
 * 2. Each day's remaining slots are walked in time order. A block grows while the next slot is
 *    adjacent in time and has the identical set of free people; otherwise a new block starts.
 * 3. Blocks never cross midnight.
 */
export function mergeFreeBlocks(slots: SlotAvailability[], hiddenBy: Interval[]): FreeBlock[] {
  const hidden = hiddenBy.map((h) => [h.start.getTime(), h.end.getTime()] as const);
  const kept = slots
    .filter((s) => s.freeIds.length > 0)
    .filter((s) => {
      const a = s.slot.start.getTime();
      const b = s.slot.end.getTime();
      return !hidden.some(([hs, he]) => overlaps(a, b, hs, he));
    })
    .sort((x, y) => x.slot.dateKey.localeCompare(y.slot.dateKey) || x.slot.startMin - y.slot.startMin);

  const blocks: FreeBlock[] = [];
  let current: FreeBlock | null = null;
  for (const s of kept) {
    const length = Math.round((s.slot.end.getTime() - s.slot.start.getTime()) / 60_000);
    const startMin = s.slot.startMin;
    const endMin = startMin + length;
    if (
      current &&
      current.dateKey === s.slot.dateKey &&
      current.endMin === startMin &&
      sameSet(current.freeIds, s.freeIds)
    ) {
      current.endMin = endMin;
      continue;
    }
    current = { dateKey: s.slot.dateKey, startMin, endMin, freeIds: s.freeIds, busy: s.busy };
    blocks.push(current);
  }
  return blocks;
}

// ---- Geometry (sections 5 and 6) ------------------------------------------------------------------

/** Vertical scale: pixels per hour. 40 from 1024 px wide, 32 below; the day view uses 48. */
export const SCALE = { desktop: 40, phone: 32, day: 48 } as const;
export const TILE_GAP = 3;
export const MIN_PLAN_HEIGHT = 20;

export type Box = { top: number; height: number };

/** Where a free block sits inside its day column, with a gap left under it. */
export function blockBox(b: Pick<FreeBlock, "startMin" | "endMin">, pxPerHour: number): Box {
  const top = ((b.startMin - GRID_START_MIN) / 60) * pxPerHour;
  const height = ((b.endMin - b.startMin) / 60) * pxPerHour - TILE_GAP;
  return { top, height: Math.max(0, height) };
}

/** Height of the whole drawn day: 08:00 to 24:00. */
export function dayHeight(pxPerHour: number): number {
  return ((GRID_END_MIN - GRID_START_MIN) / 60) * pxPerHour;
}

export type PlanInput = { id: string; start: Date; end: Date };

export type PlanPiece = {
  id: string;
  dateKey: string;
  startMin: number; // clipped to 08:00..24:00
  endMin: number;
  top: number;
  height: number; // never below MIN_PLAN_HEIGHT
  depth: 0 | 1 | 2; // cascade level
  order: number; // draw order within the day: later is on top
};

export const MAX_DEPTH = 2;

/** How far each cascade level moves a plan's left edge, as a share of the column. */
export function depthLeftPct(depth: number, compact: boolean): number {
  return depth * (compact ? 22 : 26);
}

/**
 * Positions plans for drawing. A plan is placed from its real start and end (not snapped to half
 * hours) and clipped to 08:00-24:00. One that crosses midnight becomes one piece per day. Pieces
 * entirely outside the drawn hours are dropped.
 *
 * Cascade: within a day, pieces sort by start (longer first when starts are equal); a piece's depth
 * is the number of earlier pieces it overlaps, capped at 2. Later pieces are drawn on top.
 */
export function layoutPlans(
  plans: PlanInput[],
  opts: { pxPerHour: number; minHeight?: number } = { pxPerHour: SCALE.desktop },
): PlanPiece[] {
  const minHeight = opts.minHeight ?? MIN_PLAN_HEIGHT;
  const byDay = new Map<string, { id: string; startMin: number; endMin: number }[]>();

  for (const p of plans) {
    if (p.end <= p.start) continue;
    const lastKey = ptDateKey(new Date(p.end.getTime() - 1));
    for (let key = ptDateKey(p.start); key <= lastKey; key = addDaysKey(key, 1)) {
      const startsToday = ptDateKey(p.start) === key;
      const endsToday = key === lastKey;
      const rawStart = startsToday ? ptMinutes(p.start) : 0;
      const rawEnd = endsToday ? (p.end.getTime() >= ptToDate(addDaysKey(key, 1), 0).getTime() ? 1440 : ptMinutes(p.end)) : 1440;
      const startMin = Math.max(GRID_START_MIN, rawStart);
      const endMin = Math.min(GRID_END_MIN, rawEnd);
      if (endMin <= startMin) continue;
      const list = byDay.get(key) ?? [];
      list.push({ id: p.id, startMin, endMin });
      byDay.set(key, list);
    }
  }

  const out: PlanPiece[] = [];
  for (const [dateKey, list] of [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    list.sort((a, b) => a.startMin - b.startMin || b.endMin - b.startMin - (a.endMin - a.startMin));
    list.forEach((p, i) => {
      let depth = 0;
      for (let j = 0; j < i; j++) if (overlaps(p.startMin, p.endMin, list[j].startMin, list[j].endMin)) depth++;
      out.push({
        id: p.id,
        dateKey,
        startMin: p.startMin,
        endMin: p.endMin,
        top: ((p.startMin - GRID_START_MIN) / 60) * opts.pxPerHour,
        height: Math.max(minHeight, ((p.endMin - p.startMin) / 60) * opts.pxPerHour),
        depth: Math.min(MAX_DEPTH, depth) as 0 | 1 | 2,
        order: i,
      });
    });
  }
  return out;
}

/** The plans' real time intervals, for `mergeFreeBlocks`'s `hiddenBy`. */
export function planIntervals(plans: { startsAt: string; endsAt: string }[]): Interval[] {
  return plans.map((p) => ({ start: new Date(p.startsAt), end: new Date(p.endsAt) }));
}

// ---- Tiles: faces, labels, links (sections 5 and 9) -----------------------------------------------

/** Who to show first on a tile: the viewer if they are free, then everyone else by name. */
export function orderFaces(freeIds: string[], meId: string, nameOf: (id: string) => string): string[] {
  const rest = freeIds
    .filter((id) => id !== meId)
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: "base" }) || a.localeCompare(b));
  return freeIds.includes(meId) ? [meId, ...rest] : rest;
}

/** How many faces fit on a tile (three on desktop, two on phones) and how many are left for "+N". */
export function faceSplit(count: number, compact: boolean): { shown: number; more: number } {
  const max = compact ? 2 : 3;
  const shown = Math.min(count, max);
  return { shown, more: count - shown };
}

/** What a tile of this pixel height has room for. Shorter tiles show colour only. */
export function tileContent(heightPx: number, compact: boolean): { faces: boolean; label: boolean } {
  return compact
    ? { faces: heightPx >= 22, label: false }
    : { faces: heightPx >= 30, label: heightPx >= 64 };
}

/** "7 free", or "Everyone free" when all of the included people are free. */
export function freeLabel(free: number, total: number): string {
  return total > 0 && free >= total ? "Everyone free" : `${free} free`;
}

const minutesText = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${mm === 0 ? "" : `:${String(mm).padStart(2, "0")}`} ${h >= 12 ? "PM" : "AM"}`;
};

/** "12 PM to 4 PM" for a block, with 1440 read as midnight. */
export function blockRange(b: Pick<FreeBlock, "startMin" | "endMin">): string {
  return `${minutesText(b.startMin)} to ${minutesText(b.endMin)}`;
}

/** The "Plan something here" prefill (section 9): date, start, and an end two hours later or the block's end. */
export function planSomethingTimes(
  block: Pick<FreeBlock, "dateKey" | "startMin" | "endMin">,
  now: Date,
): { date: string; start: string; end: string } {
  let startMin = block.startMin;
  // A block already under way starts at the current time, rounded up to the next half hour. If that
  // would leave no room before the block ends, keep the block's own start.
  if (ptDateKey(now) === block.dateKey) {
    const nowMin = ptMinutes(now);
    if (nowMin >= block.startMin && nowMin < block.endMin) {
      const rounded = Math.ceil(nowMin / 30) * 30;
      if (rounded < block.endMin) startMin = rounded;
    }
  }
  const endMin = Math.min(startMin + 120, block.endMin);
  const clock = (m: number) => (m >= 1440 ? "23:59" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  return { date: block.dateKey, start: clock(startMin), end: clock(endMin) };
}

// ---- Plan text (section 6) ------------------------------------------------------------------------

export type PlanView = "desktop" | "phone" | "day";

/**
 * Which optional lines fit in a plan of this height. Lines that don't fit are hidden from the bottom
 * up, and the title is always kept. Desktop shows title, time, then status; phones show title then
 * status; the day view shows title, time, place, then the pill.
 */
export function planLines(heightPx: number, view: PlanView): { time: boolean; place: boolean; status: boolean } {
  if (view === "phone") return { time: false, place: false, status: heightPx >= 32 };
  if (view === "desktop") return { time: heightPx >= 40, place: false, status: heightPx >= 58 };
  return { time: heightPx >= 46, place: heightPx >= 62, status: heightPx >= 88 };
}

/** How many more people a proposed plan needs, never below zero. */
export function planNeeds(minIn: number, inCount: number): number {
  return Math.max(0, minIn - inCount);
}

/** "Needs 2 more" on desktop and in the day view; "need 2" on phones. Empty when nobody more is needed. */
export function needsPill(need: number, compact: boolean): string {
  if (need <= 0) return "";
  return compact ? `need ${need}` : `Needs ${need} more`;
}

/** The status wording under a plan's title in the week view: "9 in", or the pill text when proposed. */
export function planStatusText(p: { status: "proposed" | "confirmed"; minIn: number; inCount: number }, compact: boolean): { text: string; pill: boolean } {
  if (p.status === "proposed") {
    const pill = needsPill(planNeeds(p.minIn, p.inCount), compact);
    if (pill) return { text: pill, pill: true };
  }
  return { text: `${p.inCount} in`, pill: false };
}

/** The day view's status: "9 in · confirmed" or "3 in · needs 2 more". */
export function dayStatusText(p: { status: "proposed" | "confirmed"; minIn: number; inCount: number }): string {
  if (p.status === "confirmed") return `${p.inCount} in · confirmed`;
  const need = planNeeds(p.minIn, p.inCount);
  return need > 0 ? `${p.inCount} in · needs ${need} more` : `${p.inCount} in · proposed`;
}

/** "Proposed plan: Pickup soccer, Saturday 4 PM to 6 PM, needs 2 more". */
export function planAriaLabel(
  p: { title: string; status: "proposed" | "confirmed"; minIn: number; inCount: number },
  dayName: string,
  range: string,
): string {
  const kind = p.status === "confirmed" ? "Confirmed plan" : "Proposed plan";
  const need = planNeeds(p.minIn, p.inCount);
  const tail = p.status === "confirmed" ? `${p.inCount} in` : need > 0 ? `needs ${need} more` : `${p.inCount} in`;
  return `${kind}: ${p.title}, ${dayName} ${range}, ${tail}`;
}
