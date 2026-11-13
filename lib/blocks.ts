import { GRID_START_MIN, SLOT_MIN } from "./time";

/** A recurring weekly busy block. Monday = 0. Times are minutes after midnight. */
export type Block = { day: number; start: number; end: number; label: string | null };

export const rowToMin = (row: number) => GRID_START_MIN + row * SLOT_MIN;

/** Sort, then merge adjacent or overlapping blocks within each day. */
export function normalize(blocks: Block[]): Block[] {
  const sorted = [...blocks].sort((a, b) => a.day - b.day || a.start - b.start);
  const out: Block[] = [];
  for (const b of sorted) {
    const last = out[out.length - 1];
    if (last && last.day === b.day && b.start <= last.end) {
      last.end = Math.max(last.end, b.end);
      last.label = last.label ?? b.label;
    } else {
      out.push({ ...b });
    }
  }
  return out;
}

export function blockAt(blocks: Block[], day: number, row: number): Block | undefined {
  const m = rowToMin(row);
  return blocks.find((b) => b.day === day && b.start <= m && m < b.end);
}

export const isBusy = (blocks: Block[], day: number, row: number) =>
  !!blockAt(blocks, day, row);

export function paintSlot(blocks: Block[], day: number, row: number): Block[] {
  if (isBusy(blocks, day, row)) return blocks;
  const start = rowToMin(row);
  return normalize([...blocks, { day, start, end: start + SLOT_MIN, label: null }]);
}

/** Remove one slot, splitting its block in two if it was in the middle. */
export function eraseSlot(blocks: Block[], day: number, row: number): Block[] {
  const m = rowToMin(row);
  const out: Block[] = [];
  for (const b of blocks) {
    if (b.day !== day || m < b.start || m >= b.end) {
      out.push(b);
      continue;
    }
    if (b.start < m) out.push({ ...b, end: m });
    if (m + SLOT_MIN < b.end) out.push({ ...b, start: m + SLOT_MIN });
  }
  return out;
}

export function setBlockLabel(
  blocks: Block[],
  day: number,
  row: number,
  label: string | null,
): Block[] {
  const target = blockAt(blocks, day, row);
  if (!target) return blocks;
  const clean = label?.trim() ? label.trim().slice(0, 40) : null;
  return blocks.map((b) => (b === target ? { ...b, label: clean } : b));
}

export function deleteBlockAt(blocks: Block[], day: number, row: number): Block[] {
  const target = blockAt(blocks, day, row);
  return target ? blocks.filter((b) => b !== target) : blocks;
}

/** Replace the given days of `blocks` with the same days from `source`. */
export function replaceDays(blocks: Block[], source: Block[], days: number[]): Block[] {
  return normalize([
    ...blocks.filter((b) => !days.includes(b.day)),
    ...source.filter((b) => days.includes(b.day)),
  ]);
}

/** Copy one day's blocks onto other days (labels included). */
export function copyDay(blocks: Block[], from: number, to: number[]): Block[] {
  const src = blocks.filter((b) => b.day === from);
  const kept = blocks.filter((b) => !to.includes(b.day));
  const copies = to.flatMap((d) => src.map((b) => ({ ...b, day: d })));
  return normalize([...kept, ...copies]);
}

/** Cells (day,row) strictly between two cells, plus the end cell, walking a straight line. */
export function cellsBetween(
  a: { day: number; row: number },
  b: { day: number; row: number },
): { day: number; row: number }[] {
  const steps = Math.max(Math.abs(b.day - a.day), Math.abs(b.row - a.row));
  const out: { day: number; row: number }[] = [];
  for (let i = 1; i <= steps; i++) {
    out.push({
      day: Math.round(a.day + ((b.day - a.day) * i) / steps),
      row: Math.round(a.row + ((b.row - a.row) * i) / steps),
    });
  }
  return out;
}
