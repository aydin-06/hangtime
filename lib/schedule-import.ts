// Everything between "Claude read a screenshot" and "saved to my schedule" that needs no UI or database:
// rounding and clipping to the 30-minute grid, merging duplicates, the add-or-replace merge, the week rules
// and the picture-sizing steps. All times are minutes after midnight (8:00 = 480, 24:00 = 1440).
import type { Block } from "@/lib/blocks";
import type { ManualInterval } from "@/lib/manual-week";
import type { ReadBlock } from "@/lib/schedule-from-image";
import { GRID_END_MIN, GRID_START_MIN, SLOT_MIN, addDaysKey } from "@/lib/time";

// ---- Drafts: what the review screen edits --------------------------------------------------------------------

/** One busy time under review. `oneOff` is the member's "Just this week" switch; `looksOneOff` is only a hint. */
export type Draft = { id: string; day: number; start: number; end: number; label: string | null; oneOff: boolean; looksOneOff: boolean };

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const roundStart = (m: number) => Math.floor(m / SLOT_MIN) * SLOT_MIN;
export const roundEnd = (m: number) => Math.ceil(m / SLOT_MIN) * SLOT_MIN;

const labelKey = (l: string | null) => (l ?? "").trim().toLowerCase();

export function outsideWarning(n: number): string {
  return `${n} ${n === 1 ? "event" : "events"} outside 8 AM to midnight ${n === 1 ? "was" : "were"} left out.`;
}

/**
 * Turns what Claude read into drafts: the start is rounded down and the end up to the nearest 30 minutes,
 * then clipped to 8 AM to midnight; anything left empty is dropped (and counted); two blocks on the same day
 * with the same label that touch or overlap become one. Sorted by day, then start. Every draft starts as a
 * weekly block (the "Just this week" switch off); `looksOneOff` only carries Claude's hint.
 */
export function prepareDrafts(read: ReadBlock[], newId: () => string = counter()): { drafts: Draft[]; outside: number; warnings: string[] } {
  let outside = 0;
  const kept: Omit<Draft, "id">[] = [];
  for (const b of read) {
    const start = Math.max(GRID_START_MIN, roundStart(toMinutes(b.start)));
    const end = Math.min(GRID_END_MIN, roundEnd(toMinutes(b.end)));
    if (end <= start) {
      outside++;
      continue;
    }
    kept.push({ day: b.day, start, end, label: b.label, oneOff: false, looksOneOff: b.looksOneOff });
  }

  // Merge same-day, same-label blocks that touch or overlap.
  const sorted = [...kept].sort((a, b) => a.day - b.day || labelKey(a.label).localeCompare(labelKey(b.label)) || a.start - b.start);
  const merged: Omit<Draft, "id">[] = [];
  for (const b of sorted) {
    const last = merged[merged.length - 1];
    if (last && last.day === b.day && labelKey(last.label) === labelKey(b.label) && b.start <= last.end) {
      last.end = Math.max(last.end, b.end);
      last.looksOneOff = last.looksOneOff && b.looksOneOff;
    } else {
      merged.push({ ...b });
    }
  }
  merged.sort((a, b) => a.day - b.day || a.start - b.start || a.end - b.end);

  return { drafts: merged.map((d) => ({ ...d, id: newId() })), outside, warnings: outside > 0 ? [outsideWarning(outside)] : [] };
}

/** A small id factory: d1, d2, … */
function counter() {
  let n = 0;
  return () => `d${++n}`;
}

/** The time choices in the review list: starts 8:00 to 23:30, ends 8:30 to 24:00, every 30 minutes. */
export const START_OPTIONS = Array.from({ length: (GRID_END_MIN - GRID_START_MIN) / SLOT_MIN }, (_, i) => GRID_START_MIN + i * SLOT_MIN);
export const END_OPTIONS = START_OPTIONS.map((m) => m + SLOT_MIN);

/** Changing the start never leaves the end at or before it: the end moves to keep at least 30 minutes. */
export function withStart(d: Draft, start: number): Draft {
  return { ...d, start, end: d.end > start ? d.end : start + SLOT_MIN };
}
/** Changing the end never leaves the start at or after it. */
export function withEnd(d: Draft, end: number): Draft {
  return { ...d, end, start: d.start < end ? d.start : end - SLOT_MIN };
}

/** Sorted by day, then start time, for the list. */
export const byDayThenStart = (a: Draft, b: Draft) => a.day - b.day || a.start - b.start || a.end - b.end;

export const foundText = (n: number) => `Found ${n} busy ${n === 1 ? "time" : "times"}`;
export const approveText = (n: number) => `Approve all (${n})`;

// ---- Weeks ------------------------------------------------------------------------------------------------------

/** Defaults to the week the picture shows, unless that is in the past; then the current week. */
export function defaultWeek(weekOf: string | null, thisWeek: string): string {
  return weekOf && weekOf >= thisWeek ? weekOf : thisWeek;
}
/** Past weeks cannot be chosen. */
export const canChooseWeek = (week: string, thisWeek: string) => week >= thisWeek;
/** The calendar date of a weekday (0 = Monday) in the week starting `week`. */
export const dateOfDay = (week: string, day: number) => addDaysKey(week, day);

// ---- What gets saved ---------------------------------------------------------------------------------------------

type Timed = { start: number; end: number; label: string | null };

const sameLabel = (a: string | null, b: string | null) => labelKey(a) === labelKey(b);

/**
 * Adds incoming times to existing ones for one day. Times that overlap join into one block that keeps the
 * existing label (an incoming label is used only when no existing block in the group has one); times that
 * only touch join when they have the same label and otherwise stay separate.
 */
export function mergeKeepingExisting<T extends Timed>(existing: T[], incoming: T[]): T[] {
  const items = [...existing.map((t) => ({ t, old: true })), ...incoming.map((t) => ({ t, old: false }))].sort(
    (a, b) => a.t.start - b.t.start || a.t.end - b.t.end || Number(b.old) - Number(a.old), // existing first on a tie
  );
  type Group = { t: T; oldLabel: string | null; newLabel: string | null };
  const groups: Group[] = [];
  for (const { t, old } of items) {
    const last = groups[groups.length - 1];
    const joins = last && (t.start < last.t.end || (t.start === last.t.end && sameLabel(t.label, last.t.label)));
    if (joins) {
      last.t = { ...last.t, end: Math.max(last.t.end, t.end) };
      if (old) last.oldLabel ??= t.label;
      else last.newLabel ??= t.label;
    } else {
      groups.push({ t: { ...t }, oldLabel: old ? t.label : null, newLabel: old ? null : t.label });
    }
  }
  return groups.map((g) => ({ ...g.t, label: g.oldLabel ?? g.newLabel }));
}

/**
 * The weekly blocks to save. Adding: for each weekday that has a new block, the existing and new times are
 * merged and only those weekdays are replaced. Replacing: all seven weekdays are replaced with only the new
 * blocks (merged with each other).
 */
export function mergeWeekly(existing: Block[], incoming: Block[], replace: boolean): { days: number[]; blocks: Block[] } {
  const days = replace ? [0, 1, 2, 3, 4, 5, 6] : [...new Set(incoming.map((b) => b.day))].sort((a, b) => a - b);
  const blocks: Block[] = [];
  for (const day of days) {
    const have = replace ? [] : existing.filter((b) => b.day === day);
    const adding = incoming.filter((b) => b.day === day);
    for (const m of mergeKeepingExisting(have, adding)) blocks.push({ ...m, day });
  }
  return { days, blocks };
}

/** Splits the approved drafts into weekly blocks and just-this-week times on dates of the chosen week. */
export function splitForSave(drafts: Draft[], week: string): { weekly: Block[]; dated: { date: string; items: ManualInterval[] }[] } {
  const weekly: Block[] = [];
  const byDate = new Map<string, ManualInterval[]>();
  for (const d of [...drafts].sort(byDayThenStart)) {
    if (!d.oneOff) {
      weekly.push({ day: d.day, start: d.start, end: d.end, label: d.label });
      continue;
    }
    const date = dateOfDay(week, d.day);
    byDate.set(date, [...(byDate.get(date) ?? []), { start: d.start, end: d.end, label: d.label }]);
  }
  return { weekly, dated: [...byDate].map(([date, items]) => ({ date, items })) };
}

// ---- The preview grid --------------------------------------------------------------------------------------------

/** What the read-only week preview draws: the current schedule faded, new weekly blocks solid, one-offs dashed. */
export function previewLayers(current: Block[], drafts: Draft[]): { current: Block[]; weekly: Block[]; oneOff: Block[] } {
  const asBlock = (d: Draft): Block => ({ day: d.day, start: d.start, end: d.end, label: d.label });
  return {
    current,
    weekly: drafts.filter((d) => !d.oneOff).map(asBlock),
    oneOff: drafts.filter((d) => d.oneOff).map(asBlock),
  };
}

// ---- The picture ---------------------------------------------------------------------------------------------------

export const MAX_EDGE = 2000;
/** Vercel limits a request body to 4.5 MB and base64 adds a third, so the JPEG has to stay under about 3.3 MB. */
export const MAX_UPLOAD_BYTES = 3_200_000;

/** Scales a picture down (never up) so its long edge is at most `maxEdge`. */
export function fitWithin(w: number, h: number, maxEdge: number = MAX_EDGE): { w: number; h: number } {
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

/** Tried in order until the JPEG fits: 2,000 px at 85% first (as specified), then smaller and lower. */
export const SIZE_STEPS: { scale: number; quality: number }[] = [
  { scale: 1, quality: 0.85 },
  { scale: 1, quality: 0.7 },
  { scale: 0.8, quality: 0.7 },
  { scale: 0.65, quality: 0.6 },
  { scale: 0.5, quality: 0.6 },
];

const HEIC = /\.(heic|heif)$/i;
const OK_TYPES = ["image/png", "image/jpeg", "image/webp", "image/heic", "image/heif"];

/** Is this a picture we try to read? PNG, JPEG, WebP, and HEIC where the browser can decode it. */
export function isReadablePicture(file: { type: string; name: string }): boolean {
  return OK_TYPES.includes(file.type) || (file.type === "" && /\.(png|jpe?g|webp|heic|heif)$/i.test(file.name));
}
export const isHeic = (file: { type: string; name: string }) => /heic|heif/.test(file.type) || HEIC.test(file.name);

export const PICTURE_MESSAGES = {
  type: "That isn't a picture type we can read. Use a PNG, JPEG, WebP or HEIC screenshot.",
  heic: "This browser can't open HEIC pictures. Take the screenshot as a PNG or JPEG, or use Safari.",
  decode: "Couldn't open that picture. Try another screenshot.",
  large: "That picture is still too large after shrinking it. Try a smaller screenshot.",
} as const;

// ---- When a save only half works ------------------------------------------------------------------------------

/** What to tell the member when a later step fails after earlier ones were saved. */
export function partialSaveMessage(saved: { weekly: boolean; dates: string[] }, failedDate: string, fmt: (date: string) => string): string {
  const parts = [...(saved.weekly ? ["your weekly schedule"] : []), ...saved.dates.map(fmt)];
  const failed = `couldn't save ${fmt(failedDate)}`;
  if (parts.length === 0) return `Couldn't save ${fmt(failedDate)}. Nothing was changed. Try again.`;
  return `Saved ${parts.join(", ")}, but ${failed}. Everything else is unchanged; check your schedule and try again.`;
}
