import { describe, expect, it } from "vitest";
import type { SlotAvailability } from "@/lib/availability";
import {
  MIN_PLAN_HEIGHT,
  SCALE,
  blockBox,
  dayHeight,
  depthLeftPct,
  layoutPlans,
  mergeFreeBlocks,
  planIntervals,
} from "@/lib/group-blocks";
import { ptToDate } from "@/lib/time";

const SAT = "2026-11-21"; // a Saturday
const SUN = "2026-11-22";
const A = "a", B = "b", C = "c", D = "d";

/** A 30-minute slot starting at `startMin` on `dateKey`, with these people free. */
function slot(dateKey: string, startMin: number, freeIds: string[], busy: SlotAvailability["busy"] = []): SlotAvailability {
  return {
    slot: { start: ptToDate(dateKey, startMin), end: ptToDate(dateKey, startMin + 30), dateKey, dayIndex: 5, startMin },
    freeIds,
    busy,
  };
}
/** Consecutive slots from `fromMin` to `toMin`, all with the same people free. */
function run(dateKey: string, fromMin: number, toMin: number, freeIds: string[]): SlotAvailability[] {
  const out: SlotAvailability[] = [];
  for (let m = fromMin; m < toMin; m += 30) out.push(slot(dateKey, m, freeIds));
  return out;
}
const at = (dateKey: string, h: number, min = 0) => ptToDate(dateKey, h * 60 + min);

describe("mergeFreeBlocks", () => {
  it("turns a six-hour run with the same three people into one block", () => {
    const blocks = mergeFreeBlocks(run(SAT, 12 * 60, 18 * 60, [A, B, C]), []);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ dateKey: SAT, startMin: 720, endMin: 1080, freeIds: [A, B, C] });
  });

  it("starts a new block when one person leaves partway", () => {
    const slots = [...run(SAT, 12 * 60, 15 * 60, [A, B, C]), ...run(SAT, 15 * 60, 18 * 60, [A, B])];
    const blocks = mergeFreeBlocks(slots, []);
    expect(blocks.map((b) => [b.startMin, b.endMin, b.freeIds.length])).toEqual([
      [720, 900, 3],
      [900, 1080, 2],
    ]);
  });

  it("treats the same people in a different order as the same set", () => {
    const slots = [slot(SAT, 720, [A, B, C]), slot(SAT, 750, [C, A, B])];
    expect(mergeFreeBlocks(slots, [])).toHaveLength(1);
  });

  it("splits around a plan in the middle: a block before and a block after", () => {
    const slots = run(SAT, 12 * 60, 18 * 60, [A, B, C]);
    const plan = { start: at(SAT, 14), end: at(SAT, 16) };
    const blocks = mergeFreeBlocks(slots, [plan]);
    expect(blocks.map((b) => [b.startMin, b.endMin])).toEqual([
      [720, 840],
      [960, 1080],
    ]);
  });

  it("removes the whole half-hour slot a plan touches, even by a quarter hour", () => {
    // The plan starts at 4:15, so the 4:00-4:30 slot is gone; the 4:30-5:00 slot too (plan runs on).
    const slots = run(SAT, 15 * 60, 18 * 60, [A, B]);
    const plan = { start: at(SAT, 16, 15), end: at(SAT, 17) };
    const blocks = mergeFreeBlocks(slots, [plan]);
    expect(blocks.map((b) => [b.startMin, b.endMin])).toEqual([
      [900, 960],
      [1020, 1080],
    ]);
  });

  it("a plan that ends at a quarter past still removes the slot it ends inside", () => {
    const slots = run(SAT, 15 * 60, 18 * 60, [A]);
    const blocks = mergeFreeBlocks(slots, [{ start: at(SAT, 15), end: at(SAT, 16, 15) }]);
    expect(blocks.map((b) => [b.startMin, b.endMin])).toEqual([[990, 1080]]); // 4:30 onwards
  });

  it("a plan that only touches a slot's edge does not remove it", () => {
    const slots = run(SAT, 15 * 60, 17 * 60, [A]);
    const blocks = mergeFreeBlocks(slots, [{ start: at(SAT, 16), end: at(SAT, 18) }]);
    expect(blocks.map((b) => [b.startMin, b.endMin])).toEqual([[900, 960]]);
  });

  it("makes no block where nobody is free", () => {
    const slots = [slot(SAT, 720, []), slot(SAT, 750, []), slot(SAT, 780, [A]), slot(SAT, 810, [])];
    const blocks = mergeFreeBlocks(slots, []);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ startMin: 780, endMin: 810, freeIds: [A] });
    expect(mergeFreeBlocks(run(SAT, 720, 900, []), [])).toEqual([]);
  });

  it("does not join blocks across a gap or across days", () => {
    const gap = [slot(SAT, 720, [A]), slot(SAT, 780, [A])]; // 12:30 is missing
    expect(mergeFreeBlocks(gap, [])).toHaveLength(2);
    const days = [slot(SAT, 1410, [A]), slot(SUN, 480, [A])]; // 11:30 PM Saturday, 8 AM Sunday
    const blocks = mergeFreeBlocks(days, []);
    expect(blocks.map((b) => b.dateKey)).toEqual([SAT, SUN]);
  });

  it("never lets a block cross midnight", () => {
    const blocks = mergeFreeBlocks([slot(SAT, 1380, [A]), slot(SAT, 1410, [A]), slot(SUN, 0, [A]), slot(SUN, 30, [A])], []);
    expect(blocks.map((b) => [b.dateKey, b.startMin, b.endMin])).toEqual([
      [SAT, 1380, 1440],
      [SUN, 0, 60],
    ]);
  });

  it("keeps the busy list from the block's first slot", () => {
    const first = slot(SAT, 720, [A], [{ userId: B, reason: "weekly", label: "Class" }]);
    const second = slot(SAT, 750, [A], [{ userId: B, reason: "conflict", label: "Other" }]);
    expect(mergeFreeBlocks([first, second], [])[0].busy).toEqual(first.busy);
  });

  it("orders blocks by day then time even if slots arrive shuffled", () => {
    const shuffled = [slot(SUN, 600, [A]), slot(SAT, 750, [A]), slot(SAT, 720, [A])];
    expect(mergeFreeBlocks(shuffled, []).map((b) => [b.dateKey, b.startMin, b.endMin])).toEqual([
      [SAT, 720, 780],
      [SUN, 600, 630],
    ]);
  });

  it("with no plans visible, every slot counts again", () => {
    const slots = run(SAT, 12 * 60, 14 * 60, [A, B]);
    expect(mergeFreeBlocks(slots, [])).toHaveLength(1);
    expect(mergeFreeBlocks(slots, planIntervals([])).length).toBe(1);
  });

  it("does not change who is free: the people in a block are exactly the slots' people", () => {
    const slots = run(SAT, 720, 900, [D, A]);
    expect(mergeFreeBlocks(slots, [])[0].freeIds).toEqual([D, A]);
  });
});

describe("blockBox and dayHeight", () => {
  it("positions from 08:00 and leaves a 3 px gap", () => {
    expect(blockBox({ startMin: 480, endMin: 600 }, 40)).toEqual({ top: 0, height: 77 }); // 2 h = 80 - 3
    expect(blockBox({ startMin: 720, endMin: 960 }, 40)).toEqual({ top: 160, height: 157 });
    expect(blockBox({ startMin: 720, endMin: 750 }, 32)).toEqual({ top: 128, height: 13 });
  });
  it("draws 16 hours", () => {
    expect(dayHeight(40)).toBe(640);
    expect(dayHeight(32)).toBe(512);
    expect(dayHeight(SCALE.day)).toBe(768);
  });
});

describe("layoutPlans", () => {
  const plan = (id: string, dateKey: string, sh: number, eh: number, sm = 0, em = 0) => ({ id, start: at(dateKey, sh, sm), end: at(dateKey, eh, em) });
  const opts = { pxPerHour: 40 };

  it("positions a plan from its real times", () => {
    const [p] = layoutPlans([plan("p", SAT, 10, 12, 30, 0)], opts);
    expect(p).toMatchObject({ dateKey: SAT, startMin: 630, endMin: 720, top: 100, height: 60, depth: 0 });
  });

  it("does not snap to half hours", () => {
    const [p] = layoutPlans([plan("p", SAT, 10, 10, 10, 50)], opts);
    expect(p.top).toBeCloseTo(86.67, 1);
    expect(p.height).toBeCloseTo(26.67, 1);
  });

  it("never draws a plan shorter than 20 px", () => {
    const [p] = layoutPlans([plan("p", SAT, 10, 10, 0, 10)], opts);
    expect(p.height).toBe(MIN_PLAN_HEIGHT);
  });

  it("clips to the drawn hours, 08:00 to 24:00", () => {
    const [early] = layoutPlans([plan("e", SAT, 6, 9)], opts);
    expect(early).toMatchObject({ startMin: 480, endMin: 540, top: 0 });
    const [late] = layoutPlans([{ id: "l", start: at(SAT, 23), end: ptToDate(SUN, 0) }], opts);
    expect(late).toMatchObject({ startMin: 1380, endMin: 1440 });
    expect(layoutPlans([plan("x", SAT, 2, 5)], opts)).toEqual([]); // entirely before 8 AM
  });

  it("splits a plan that crosses midnight into one piece per day", () => {
    const pieces = layoutPlans([{ id: "n", start: at(SAT, 23), end: at(SUN, 9, 30) }], opts);
    expect(pieces.map((p) => [p.dateKey, p.startMin, p.endMin])).toEqual([
      [SAT, 1380, 1440],
      [SUN, 480, 570], // 12-8 AM is not drawn, so Sunday's piece starts at 8
    ]);
  });

  it("draws only the daytime part of an overnight plan that ends before 8 AM", () => {
    const pieces = layoutPlans([{ id: "n", start: at(SAT, 22), end: at(SUN, 2) }], opts);
    expect(pieces.map((p) => p.dateKey)).toEqual([SAT]);
  });

  it("cascades two overlapping plans: depth 0 then 1, later on top", () => {
    const pieces = layoutPlans([plan("late", SAT, 11, 13), plan("early", SAT, 10, 12)], opts);
    const by = Object.fromEntries(pieces.map((p) => [p.id, p]));
    expect(by.early).toMatchObject({ depth: 0, order: 0 });
    expect(by.late).toMatchObject({ depth: 1, order: 1 });
  });

  it("cascades three mutually overlapping plans to depths 0, 1 and 2", () => {
    const pieces = layoutPlans([plan("a", SAT, 10, 14), plan("b", SAT, 11, 14), plan("c", SAT, 12, 14)], opts);
    expect(pieces.map((p) => [p.id, p.depth])).toEqual([["a", 0], ["b", 1], ["c", 2]]);
  });

  it("caps the depth at 2 however many overlap", () => {
    // five plans starting 0, 5, 10, 15 and 20 minutes past 10, all running to 2 PM
    const many = ["a", "b", "c", "d", "e"].map((id, i) => plan(id, SAT, 10, 14, i * 5));
    const pieces = layoutPlans(many, opts);
    expect(Math.max(...pieces.map((p) => p.depth))).toBe(2);
    expect(pieces.map((p) => p.depth)).toEqual([0, 1, 2, 2, 2]);
  });

  it("counts only the earlier plans a plan overlaps, so a chain returns to depth 1", () => {
    // a overlaps b, b overlaps c, but a and c do not overlap
    const pieces = layoutPlans([plan("a", SAT, 10, 12), plan("b", SAT, 11, 13), plan("c", SAT, 12, 14)], opts);
    expect(pieces.map((p) => [p.id, p.depth])).toEqual([["a", 0], ["b", 1], ["c", 1]]);
  });

  it("puts a longer plan first when starts are equal", () => {
    const pieces = layoutPlans([plan("short", SAT, 10, 11), plan("long", SAT, 10, 13)], opts);
    expect(pieces.map((p) => [p.id, p.depth])).toEqual([["long", 0], ["short", 1]]);
  });

  it("does not treat back-to-back plans as overlapping", () => {
    const pieces = layoutPlans([plan("a", SAT, 10, 11), plan("b", SAT, 11, 12)], opts);
    expect(pieces.map((p) => p.depth)).toEqual([0, 0]);
  });

  it("keeps each day's cascade separate", () => {
    const pieces = layoutPlans([plan("a", SAT, 10, 12), plan("b", SUN, 10, 12)], opts);
    expect(pieces.map((p) => [p.dateKey, p.depth])).toEqual([[SAT, 0], [SUN, 0]]);
  });

  it("scales with pixels per hour, and ignores plans that end before they start", () => {
    const [p] = layoutPlans([plan("p", SAT, 10, 12)], { pxPerHour: 32 });
    expect(p).toMatchObject({ top: 64, height: 64 });
    expect(layoutPlans([{ id: "bad", start: at(SAT, 12), end: at(SAT, 10) }], opts)).toEqual([]);
  });

  it("shifts each depth level by 26% on desktop and 22% on phones", () => {
    expect([0, 1, 2].map((d) => depthLeftPct(d, false))).toEqual([0, 26, 52]);
    expect([0, 1, 2].map((d) => depthLeftPct(d, true))).toEqual([0, 22, 44]);
  });
});
