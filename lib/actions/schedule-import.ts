"use server";

import { z } from "zod";
import { UserError, memberAction } from "@/lib/auth";
import { saveBusyDays, saveManualDay } from "@/lib/actions/availability";
import { getMySchedule, getWeekEdits } from "@/lib/data";
import type { Block } from "@/lib/blocks";
import { mergeKeepingExisting, mergeWeekly, partialSaveMessage } from "@/lib/schedule-import";
import { GRID_END_MIN, GRID_START_MIN, fmtDateKey, ptToDate, weekStartKey } from "@/lib/time";

const timed = {
  start: z.number().int().min(GRID_START_MIN).max(1410),
  end: z.number().int().min(GRID_START_MIN + 30).max(GRID_END_MIN),
  label: z.string().trim().max(40).nullable(),
};
const onGrid = (b: { start: number; end: number }) => b.start % 30 === 0 && b.end % 30 === 0 && b.end > b.start;

const importSchema = z.object({
  weekly: z.array(z.object({ day: z.number().int().min(0).max(6), ...timed }).refine(onGrid, "Busy times sit on 30-minute marks.")).max(200),
  dated: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        items: z.array(z.object(timed).refine(onGrid, "Busy times sit on 30-minute marks.")).min(1).max(60),
      }),
    )
    .max(7),
  replaceWeekly: z.boolean(),
});

export type ImportInput = z.input<typeof importSchema>;

/**
 * "Approve all": saves everything from a screenshot in one action. Weekly blocks are merged into the weekly
 * schedule (or replace it, when asked) through saveBusyDays, only for the weekdays that need it. Just-this-week
 * blocks are added to each date's existing hand-painted times through saveManualDay, passing that date's skips
 * back unchanged so nothing is lost; dated times are never removed. If a later step fails, the message says what
 * was saved.
 */
export async function importSchedule(input: ImportInput) {
  return memberAction(async ({ userId }) => {
    const v = importSchema.parse(input);
    if (v.weekly.length === 0 && v.dated.length === 0 && !v.replaceWeekly) throw new UserError("There's nothing to save.");

    // Just-this-week blocks all go to one future week.
    let week: string | null = null;
    if (v.dated.length > 0) {
      const weeks = new Set(v.dated.map((d) => weekStartKey(ptToDate(d.date, 720))));
      if (weeks.size !== 1) throw new UserError("Pick one week for the just-this-week times.");
      week = [...weeks][0];
      if (week < weekStartKey(new Date())) throw new UserError("Past weeks can't be changed. Pick this week or a later one.");
    }

    const saved = { weekly: false, dates: [] as string[] };

    // 1. Weekly: one atomic save of the affected weekdays.
    if (v.weekly.length > 0 || v.replaceWeekly) {
      const rows = (await getMySchedule(userId)).blocks;
      const existing: Block[] = rows.map((b) => ({ day: b.day_of_week, start: b.start_min, end: b.end_min, label: b.label }));
      const merged = mergeWeekly(existing, v.weekly.map((b) => ({ ...b })), v.replaceWeekly);
      if (merged.days.length > 0) {
        const res = await saveBusyDays({
          days: merged.days,
          blocks: merged.blocks.map((b) => ({ day_of_week: b.day, start_min: b.start, end_min: b.end, label: b.label })),
        });
        if (!res.ok) throw new UserError(res.error);
        saved.weekly = true;
      }
    }

    // 2. Just this week: each date keeps what it already has, plus the new times.
    if (week) {
      const edits = await getWeekEdits(userId, week, new Map());
      for (const d of [...v.dated].sort((a, b) => a.date.localeCompare(b.date))) {
        const day = edits.find((e) => e.dateKey === d.date);
        const merged = mergeKeepingExisting(day?.manual ?? [], d.items);
        const res = await saveManualDay({
          day: d.date,
          busy: merged.map((i) => ({ start_min: i.start, end_min: i.end, label: i.label })),
          skips: (day?.skips ?? []).map((s) => ({ start_min: s.start, end_min: s.end })),
        });
        if (!res.ok) throw new UserError(partialSaveMessage(saved, d.date, (x) => fmtDateKey(x, "EEE MMM d")));
        saved.dates.push(d.date);
      }
    }

    return { weekly: saved.weekly, dates: saved.dates, week };
  });
}
